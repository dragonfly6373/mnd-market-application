// Answering one survey (Storefront SAD §4 J10, ADR-016 D4–D7, D9, D12, D13; E04-T03). The steps, the profile checks
// and the flow hook that holds the answers in component state only: never logged, stored or put in a URL (D13).
// The one-time `receiptCode` of a submission lives in this hook's state and is gone when the page closes.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useApiClient } from '../api/storefront-api.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import { SurveyProblem, answeredSurveysKey, buildSubmission, fetchAnsweredSurveys, invalidFields, surveyProblem, usePendingSurveys, useSurvey, useSurveyMutations, surveyDefinitionKey, validateAnswers, visibleQuestions } from './surveys.js';

/** The profile fields a respondent fills in: `time` is collected by the server, so nothing is asked (ADR-016 D7). */
export const askableProfileFields = (survey) => survey.profileFields.filter((f) => f.field !== 'time');

/**
 * The screens of the form, in order: one per page that still has a shown question, and one profile screen (the
 * collection notice and the profile fields) first or last as `profilePlacement` says. A survey with a notice but no
 * profile field shows the notice on its last question screen (`notice: true`).
 */
export function surveySteps(survey, answers, { profilePlacement = 'last' } = {}) {
  const shown = visibleQuestions(survey.questions, answers);
  const pages = [...new Set(shown.map((q) => q.page))].sort((a, b) => a - b);
  const steps = pages.map((page) => ({ kind: 'questions', page, questions: shown.filter((q) => q.page === page), notice: false }));
  if (askableProfileFields(survey).length > 0) {
    const profile = { kind: 'profile', notice: true };
    if (profilePlacement === 'first') steps.unshift(profile);
    else steps.push(profile);
  } else if (survey.notice.items.length > 0 && steps.length > 0) {
    steps[steps.length - 1].notice = true;
  }
  return steps;
}

const BLANK = (value) => typeof value !== 'string' || value.trim() === '';

/** Required profile fields that are empty: `{ ok, errors }` keyed by field (a Vietnamese message). Religion is never required. */
export function validateProfile(survey, profile) {
  const errors = {};
  for (const { field, requirement } of askableProfileFields(survey)) {
    if (requirement !== 'required') continue;
    if (field === 'name' && BLANK(profile.name)) errors.name = 'Vui lòng nhập tên.';
    if (field === 'contact' && (BLANK(profile.contactType) || BLANK(profile.contactValue))) errors.contact = 'Vui lòng nhập cách liên hệ.';
    if (field === 'gender' && BLANK(profile.gender)) errors.gender = 'Vui lòng chọn một mục.';
    if (field === 'age' && BLANK(profile.birthdate)) errors.age = 'Vui lòng nhập ngày sinh.';
    if (field === 'location' && BLANK(profile.cityCode)) errors.location = 'Vui lòng chọn tỉnh, thành phố.';
  }
  if (profile.religionCode && profile.religionConsent !== true) errors.religion = 'Cần đồng ý riêng để chia sẻ thông tin này.';
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, errors: {} };
}

/** The pending item of one order, when there is one (the card "Khảo sát về đơn này", ADR-016 D2). */
export const pendingForOrder = (items, orderId) => (items ?? []).find((item) => item.orderId === orderId) ?? null;

const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const deviceTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};

/**
 * The state of the answering form. Returns the survey query, the `steps`, the current `step`, `answers`, `profile`,
 * `errors` (by question key or profile field), the last submission `problem`, the one-time `receipt` and the actions.
 * A `409` (the survey or its notice changed) reloads the definition and keeps the typed answers whose keys still
 * exist (ADR-016 D12). `dirty` is true while there is something to lose.
 */
export function useSurveyAnswering({ surveyId, invitationId = null }) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const signedIn = useSessionStore((s) => s.status) === SessionStatus.SIGNED_IN;
  const query = useSurvey(surveyId, { enabled: signedIn });
  const { submit } = useSurveyMutations();
  const [answers, setAnswers] = useState({});
  const [profile, setProfile] = useState({});
  const [contactRequested, setContactRequested] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [reloaded, setReloaded] = useState(false);
  // The reward code once a re-read of the answered list found it (ADR-020 D3); `checkingReward` and `rewardProblem` follow that read.
  const [rewardRead, setRewardRead] = useState(null);
  const [checkingReward, setCheckingReward] = useState(false);
  const [rewardProblem, setRewardProblem] = useState(false);
  const key = useRef(null);

  const survey = query.data ?? null;
  const steps = survey ? surveySteps(survey, answers, { profilePlacement: survey.profilePlacement ?? 'last' }) : [];
  const index = Math.min(stepIndex, Math.max(steps.length - 1, 0));
  const step = steps[index] ?? null;
  const dirty = !receipt && (Object.keys(answers).length > 0 || Object.values(profile).some((v) => v));

  const check = (current) => {
    if (!survey || !current) return { ok: true, errors: {} };
    if (current.kind === 'profile') return validateProfile(survey, profile);
    const result = validateAnswers(survey.questions, answers);
    const own = Object.fromEntries(Object.entries(result.errors).filter(([k]) => current.questions.some((q) => q.key === k)));
    return Object.keys(own).length ? { ok: false, errors: own } : { ok: true, errors: {} };
  };

  return {
    query,
    survey,
    steps,
    step,
    stepIndex: index,
    isLast: index === steps.length - 1,
    answers,
    profile,
    contactRequested,
    errors,
    problem,
    receipt,
    /** The reward of the submission: `{ code }` (`code` null while pending) or null for "no reward" (ADR-020 D2, D3). */
    reward: rewardRead ?? receipt?.reward ?? null,
    checkingReward,
    rewardProblem,
    /** One re-read of the answered list, which makes the backend retry a pending issue; no polling (ADR-020 D3). */
    checkReward: async () => {
      setCheckingReward(true);
      setRewardProblem(false);
      try {
        const answered = await queryClient.fetchQuery({ queryKey: answeredSurveysKey(0), queryFn: ({ signal }) => fetchAnsweredSurveys(apiClient, { page: 0, signal }), staleTime: 0 });
        const row = answered.items.find((item) => item.surveyId === surveyId);
        if (row?.reward) setRewardRead(row.reward);
        else setRewardProblem(true);
      } catch {
        setRewardProblem(true);
      } finally {
        setCheckingReward(false);
      }
    },
    reloaded,
    dirty,
    busy: submit.isPending,
    setAnswer: (questionKey, value) => {
      setAnswers((current) => ({ ...current, [questionKey]: value }));
      setErrors((current) => ({ ...current, [questionKey]: undefined }));
    },
    setProfileField: (field, value) => {
      setProfile((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    },
    setContactRequested,
    back: () => {
      setErrors({});
      setStepIndex(Math.max(index - 1, 0));
    },
    /** Checks the current screen; moves on when it holds. Returns whether it moved. */
    next: () => {
      const result = check(step);
      setErrors(result.errors);
      if (!result.ok) return false;
      setProblem(null);
      setStepIndex(Math.min(index + 1, steps.length - 1));
      return true;
    },
    /** Checks the whole form and sends it; returns true when the backend stored the response. */
    send: async () => {
      if (!survey) return false;
      const whole = validateAnswers(survey.questions, answers);
      const profileResult = validateProfile(survey, profile);
      if (!whole.ok || !profileResult.ok) {
        const all = { ...whole.errors, ...profileResult.errors };
        setErrors(all);
        // Go to the first screen that holds an error.
        const target = steps.findIndex((s) => (s.kind === 'profile' ? !profileResult.ok : s.questions.some((q) => all[q.key])));
        if (target >= 0) setStepIndex(target);
        return false;
      }
      setProblem(null);
      key.current ??= newKey();
      const body = buildSubmission({ survey, answers, profile, invitationId, contactRequested, timeZone: deviceTimeZone() });
      try {
        const result = await submit.mutateAsync({ surveyId, body, idempotencyKey: key.current });
        setReceipt(result ?? { surveyId, respondentMode: survey.respondentMode, receiptCode: null, submittedOn: null });
        key.current = null;
        return true;
      } catch (error) {
        const kind = surveyProblem(error);
        // An offline attempt may be retried with the same key; any answer from the backend ends the attempt.
        if (kind !== SurveyProblem.OFFLINE) key.current = null;
        if (kind === SurveyProblem.CHANGED) {
          await queryClient.invalidateQueries({ queryKey: surveyDefinitionKey(surveyId) });
          setReloaded(true);
          setStepIndex(0);
        }
        if (kind === SurveyProblem.INVALID) {
          // The backend named the inputs (E16-T25 `field`): mark them and open the first screen that holds one.
          const named = invalidFields(error);
          const marked = {};
          for (const questionKey of named.questions) marked[questionKey] = 'Câu trả lời chưa hợp lệ.';
          for (const field of named.profile) marked[field] = 'Thông tin chưa hợp lệ.';
          if (Object.keys(marked).length) {
            setErrors(marked);
            const target = steps.findIndex((s) => (s.kind === 'profile' ? named.profile.length > 0 : s.questions.some((q) => marked[q.key])));
            if (target >= 0) setStepIndex(target);
          }
        }
        setProblem(kind);
        return false;
      }
    },
    clearReloaded: () => setReloaded(false),
  };
}

/** The pending survey of a delivered order, or null (the card "Khảo sát về đơn này"); reads nothing until `enabled`. */
export function useOrderSurvey(orderId, { enabled = true } = {}) {
  const query = usePendingSurveys({ enabled });
  return pendingForOrder(query.data?.items, orderId);
}

/** The client route that answers one survey; the invitation ID is the only thing in the query string (ADR-016 D13). */
export const surveyPath = (surveyId, invitationId) => `/surveys/${encodeURIComponent(surveyId)}${invitationId ? `?invitation=${encodeURIComponent(invitationId)}` : ''}`;
