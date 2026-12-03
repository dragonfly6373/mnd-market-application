// The answered history, the shared results and "my answers" (Storefront SAD §4 J10, ADR-016 D10, D11, D13; E04-T04).
// Stored answers and the receipt code are personal data or a credential: held in component state, a ref and the query
// cache only, never logged, stored or put in a URL. The code is used for one read (and one withdrawal while the
// result is open), then cleared.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ErrorKind } from '@mnd-market/api-client';
import { useApiClient } from '../api/storefront-api.js';
import { SessionStatus, useSessionStore } from '../stores/session-store.js';
import {
  fetchOwnResponse, fetchResponseByReceipt, fetchSurvey, surveyDefinitionKey, surveyKeys, surveyProblem, useAnsweredSurveys, useSurvey, useSurveyResults, withdrawOwnResponse, withdrawResponseByReceipt,
} from './surveys.js';

/** The answered history with paging: `page` (0-based), `pages`, and the items. */
export function useAnsweredHistory() {
  const [page, setPage] = useState(0);
  const query = useAnsweredSurveys(page);
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / Math.max(data.limit, 1))) : 1;
  return {
    items: data?.items,
    total: data?.total ?? 0,
    page,
    pages,
    isLoading: query.isPending,
    isFetching: query.isFetching,
    error: query.error,
    onRetry: () => query.refetch(),
    previous: page > 0 ? () => setPage(page - 1) : null,
    next: page + 1 < pages ? () => setPage(page + 1) : null,
  };
}

/**
 * The results page of one survey: the shared results (aggregates only) with the survey's question labels when the
 * definition can be read (otherwise a question shows by key). A `404` is "no results to show".
 */
export function useSurveyResultsView(surveyId) {
  const results = useSurveyResults(surveyId);
  const signedIn = useSessionStore((st) => st.status) === SessionStatus.SIGNED_IN;
  const survey = useSurvey(surveyId, { enabled: signedIn });
  const labels = new Map((survey.data?.questions ?? []).map((q) => [q.key, q.label]));
  return {
    results: results.data ?? null,
    labelOf: (key) => labels.get(key) ?? key,
    isLoading: results.isPending,
    error: results.error,
    notFound: results.error?.kind === ErrorKind.NOT_FOUND,
    onRetry: () => results.refetch(),
  };
}

/** A stored response with the question labels and option labels to show it. */
export function describeAnswers(survey, stored) {
  const byKey = new Map((survey?.questions ?? []).map((q) => [q.key, q]));
  return stored.answers.map((a) => {
    const question = byKey.get(a.questionKey);
    const optionLabel = (code) => question?.options.find((o) => o.code === code)?.label ?? code;
    let shown;
    if (a.value !== null) shown = String(a.value);
    else if (a.choices) shown = a.choices.map(optionLabel).join(', ');
    else shown = a.text ?? '';
    return { questionKey: a.questionKey, label: question?.label ?? a.questionKey, shown };
  });
}

const refresh = (queryClient) => queryClient.invalidateQueries({ queryKey: [...surveyKeys.all, 'answered'] });

/**
 * "My answers" of one answered survey by account (R28, backend E16-T27, built). Opened on demand: `open()`
 * reads the response; a `404` means a `confidential` response, reachable only with the receipt code (`byCode`).
 * `withdraw()` deletes it; the history refreshes.
 */
export function useOwnResponse(surveyId) {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const [state, setState] = useState({ status: 'closed', answers: null, problem: null });
  return {
    ...state,
    open: async () => {
      setState({ status: 'loading', answers: null, problem: null });
      try {
        const [stored, survey] = await Promise.all([
          fetchOwnResponse(apiClient, surveyId),
          queryClient.fetchQuery({ queryKey: surveyDefinitionKey(surveyId), queryFn: ({ signal }) => fetchSurvey(apiClient, surveyId, { signal }) }).catch(() => null),
        ]);
        setState({ status: 'open', answers: stored ? describeAnswers(survey, stored) : [], problem: null });
      } catch (error) {
        setState({ status: 'closed', answers: null, problem: error?.kind === ErrorKind.NOT_FOUND ? 'by-code' : surveyProblem(error) });
      }
    },
    close: () => setState({ status: 'closed', answers: null, problem: null }),
    withdraw: async () => {
      try {
        await withdrawOwnResponse(apiClient, surveyId);
        setState({ status: 'closed', answers: null, problem: null });
        await refresh(queryClient);
        return true;
      } catch (error) {
        setState((current) => ({ ...current, problem: surveyProblem(error) }));
        return false;
      }
    },
  };
}

/**
 * "Xem câu trả lời của tôi" by receipt code (ADR-016 D11). `lookup(code)` reads once; the code is kept in a ref only
 * while the result is open, so it can be withdrawn, and cleared on `close()`, a withdrawal or unmount.
 */
export function useReceiptLookup() {
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const code = useRef(null);
  const [state, setState] = useState({ status: 'idle', surveyName: null, answers: null, problem: null });
  const reset = (next = {}) => {
    code.current = null;
    setState({ status: 'idle', surveyName: null, answers: null, problem: null, ...next });
  };
  return {
    ...state,
    lookup: async (receiptCode) => {
      const value = receiptCode.trim();
      if (!value) return false;
      setState({ status: 'loading', surveyName: null, answers: null, problem: null });
      try {
        const stored = await fetchResponseByReceipt(apiClient, value);
        if (!stored) throw Object.assign(new Error('empty'), { kind: ErrorKind.NOT_FOUND });
        const survey = await queryClient.fetchQuery({ queryKey: surveyDefinitionKey(stored.surveyId), queryFn: ({ signal }) => fetchSurvey(apiClient, stored.surveyId, { signal }) }).catch(() => null);
        code.current = value;
        setState({ status: 'open', surveyName: survey?.name ?? null, answers: describeAnswers(survey, stored), problem: null });
        return true;
      } catch (error) {
        code.current = null;
        setState({ status: 'idle', surveyName: null, answers: null, problem: error?.kind === ErrorKind.NOT_FOUND ? 'receipt-not-found' : surveyProblem(error) });
        return false;
      }
    },
    close: () => reset(),
    withdraw: async () => {
      if (!code.current) return false;
      try {
        await withdrawResponseByReceipt(apiClient, code.current);
        reset({ status: 'withdrawn' });
        await refresh(queryClient);
        return true;
      } catch (error) {
        setState((current) => ({ ...current, problem: surveyProblem(error) }));
        return false;
      }
    },
  };
}

/** The Vietnamese line for the history and lookup problems that `surveyProblemText` does not word. */
export function historyProblemText(problem) {
  if (problem === 'by-code') return 'Câu trả lời ẩn danh chỉ xem được bằng mã biên nhận.';
  if (problem === 'receipt-not-found') return 'Không tìm thấy câu trả lời với mã này. Kiểm tra lại mã biên nhận.';
  return null;
}
