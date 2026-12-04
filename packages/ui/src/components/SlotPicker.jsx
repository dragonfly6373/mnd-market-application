// Slot picker for a bookable variant (Storefront SAD §4 J11, ADR-017 D2–D4, D9, D11, D12; ADR-019; E05-T02). A native modal
// <dialog> on the stall page: day tabs, one radio per slot, a quantity, and "Giữ chỗ", which is the cart add-line with the
// `slotId` (the hold is the cart's, ADR-017 D4). Presentational: the page owns the sign-in state and the add call and passes
// `useSlots` (shared-logic useSlotAvailability; ui may not import hooks) to read the availability, `problem` for a refusal
// of the add, and `signIn` for a signed-out buyer (who sees the slots but no confirm button, ADR-017 D4). The price shown is
// informational: the hold locks the real price and the client never sends one (ADR-001 D5). Nothing is stored.
// ADR-023 D5, D6: the same picker reschedules a booking (`title`, `confirmLabel`, `fixedQuantity`, `excludeSlotId`) and offers
// "Báo khi có chỗ" on a full slot (`onWaitlist`); every added prop is optional, so the stall page's use is unchanged.
import { DEFAULT_WINDOW_DAYS, MARKET_TIME_ZONE, MAX_WINDOW_DAYS, WAITLIST_GROUP_MAX, bookingProblem, bookingProblemText, formatVnd, groupSlotsByDay, maxSlotQuantity } from '@mnd-market/shared-logic';
import { useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { trapTab, useModalDialog } from './modal-dialog.js';
import { useOnline } from './use-online.js';

const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: MARKET_TIME_ZONE });
const clock = (iso) => timeFormat.format(new Date(iso));
const dayFormat = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: MARKET_TIME_ZONE });
const dayLongFormat = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: MARKET_TIME_ZONE });
// `day` is a market day `YYYY-MM-DD`; noon in the market zone is the same day everywhere.
const dayDate = (day) => new Date(`${day}T12:00:00+07:00`);

const priceText = (price) => (price && Number.isInteger(price.amount) && price.currencyCode === 'VND' ? formatVnd(price.amount) : '');

/** The words of one slot, also its accessible name: time, places left, price (ADR-017 D12). */
export function slotLabel(slot) {
  const places = slot.remaining > 0 ? `còn ${slot.remaining} chỗ` : 'hết chỗ';
  const price = priceText(slot.price);
  return `${clock(slot.startsAt)}–${clock(slot.endsAt)}, ${places}${price ? `, ${price}` : ''}`;
}

/**
 * @param {object} props
 * @param {string} props.dish product title; `variantTitle` the option; `durationMinutes` the slot length, or null
 * @param {(days: number) => object} props.useSlots a hook returning the availability query for a window of `days` days
 * @param {boolean} props.signedIn false shows `signIn` in place of the confirm button
 * @param {import('react').ReactNode} [props.signIn]
 * @param {boolean} [props.busy] the add-line call is running
 * @param {string|null} [props.problem] the Vietnamese refusal of the last add, or null
 * @param {(choice: { slotId: string, quantity: number }) => void} props.onConfirm
 * @param {() => void} props.onCancel
 * @param {string} [props.title] the dialog's title (default "Chọn giờ")
 * @param {string} [props.confirmLabel] and `busyLabel`: the confirm button's words (default "Giữ chỗ")
 * @param {number|null} [props.fixedQuantity] a reschedule keeps the booking's quantity: no stepper, and a slot with fewer places is unavailable
 * @param {string|null} [props.excludeSlotId] the booking's current slot, not offered
 * @param {string|null} [props.notice] a line shown above the slots (e.g. a missing cluster)
 * @param {((slot: object, groupSize: number) => void)|null} [props.onWaitlist] shows "Báo khi có chỗ" on a full slot for a signed-in buyer; it asks the group size first (ADR-035 D8)
 * @param {Set<string>} [props.waitlisted] slot IDs the buyer already waits for
 * @param {string|null} [props.waitlistBusySlotId] the slot whose waitlist call is running
 * @param {string|null} [props.waitlistProblem] the Vietnamese refusal of the last waitlist call
 */
export function SlotPicker({ dish, variantTitle = '', durationMinutes = null, useSlots, signedIn, signIn = null, busy = false, problem = null, onConfirm, onCancel, title = 'Chọn giờ', confirmLabel = 'Giữ chỗ', busyLabel = 'Đang giữ chỗ…', fixedQuantity = null, excludeSlotId = null, notice = null, onWaitlist = null, waitlisted = new Set(), waitlistBusySlotId = null, waitlistProblem = null }) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const ids = useId();
  const online = useOnline();
  const [days, setDays] = useState(DEFAULT_WINDOW_DAYS);
  const [dayChoice, setDayChoice] = useState(null);
  const [slotId, setSlotId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  // ADR-035 D8: the full slot whose group size is being asked, and that size.
  const [askSlotId, setAskSlotId] = useState(null);
  const [groupSize, setGroupSize] = useState(1);
  useModalDialog(dialogRef, cancelRef);
  const query = useSlots(days);

  const slots = (query.data ?? []).filter((s) => s.slotId !== excludeSlotId);
  const unavailable = (s) => s.remaining === 0 || (fixedQuantity !== null && s.remaining < fixedQuantity);
  const groups = groupSlotsByDay(slots);
  const group = groups.find((g) => g.day === dayChoice) ?? groups[0] ?? null;
  const slot = slots.find((s) => s.slotId === slotId) ?? null;
  const limit = maxSlotQuantity(slot);
  const chosenQuantity = fixedQuantity ?? quantity;
  const refusal = query.error ? bookingProblem(query.error) : null;
  const canRetry = refusal !== null && !refusal.startsWith('region') && refusal !== 'not-found';
  const canWiden = days < MAX_WINDOW_DAYS && !query.error;
  const stale = !online && Boolean(query.data);
  const ready = Boolean(slot) && chosenQuantity >= 1 && chosenQuantity <= limit && !busy && !stale;

  const choose = (next) => {
    setSlotId(next.slotId);
    setQuantity(Math.min(Math.max(next.minParticipants ?? 1, 1), Math.max(next.remaining, 1)));
  };

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-modal="true"
      aria-labelledby={`${ids}-title`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
          return;
        }
        trapTab(event, dialogRef.current);
      }}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onCancel();
      }}
    >
      <div className="confirm-dialog__panel slot-picker">
        <h2 id={`${ids}-title`} className="confirm-dialog__title">
          {title}
        </h2>
        <p className="order-detail__muted">
          {dish}
          {variantTitle && variantTitle !== dish ? ` · ${variantTitle}` : ''}
          {durationMinutes ? ` · ${durationMinutes} phút` : ''}
        </p>

        {notice && <p className="slot-picker__status">{notice}</p>}
        {query.isLoading && (
          <p className="slot-picker__status" role="status">
            <Icon name="loading" className="mdi-spin" /> Đang tải giờ trống…
          </p>
        )}
        {query.error && (
          <div className="slot-picker__status" role="alert">
            <p>{bookingProblemText(refusal)}</p>
            {canRetry && (
              <button type="button" className="button" onClick={() => query.refetch()}>
                Thử lại
              </button>
            )}
          </div>
        )}
        {stale && (
          <p className="slot-picker__status" role="status">
            Có thể đã cũ: bạn đang ngoại tuyến.
          </p>
        )}

        {query.data && groups.length === 0 && (
          <div className="slot-picker__status">
            <p>Không còn giờ trống trong khoảng này.</p>
          </div>
        )}
        {groups.length > 0 && (
          <>
            <div role="tablist" aria-label="Chọn ngày" className="slot-picker__days">
              {groups.map((g) => (
                <button
                  key={g.day}
                  type="button"
                  role="tab"
                  id={`${ids}-tab-${g.day}`}
                  aria-selected={g === group}
                  aria-controls={`${ids}-panel`}
                  tabIndex={g === group ? 0 : -1}
                  className={g === group ? 'slot-picker__day slot-picker__day--selected' : 'slot-picker__day'}
                  onClick={() => setDayChoice(g.day)}
                >
                  {dayFormat.format(dayDate(g.day))}
                </button>
              ))}
            </div>
            <div role="tabpanel" id={`${ids}-panel`} aria-labelledby={`${ids}-tab-${group.day}`}>
              <div role="radiogroup" aria-label={`Giờ trống ${dayLongFormat.format(dayDate(group.day))}`} className="slot-picker__slots">
                {group.slots.map((s) => (
                  <div key={s.slotId} className="slot-picker__row">
                  <label className={unavailable(s) ? 'slot-picker__slot slot-picker__slot--full' : 'slot-picker__slot'}>
                    <input type="radio" name={`${ids}-slot`} value={s.slotId} checked={slotId === s.slotId} disabled={unavailable(s)} aria-label={slotLabel(s)} onChange={() => choose(s)} />
                    <span className="slot-picker__time">
                      {clock(s.startsAt)}–{clock(s.endsAt)}
                    </span>
                    <span className="slot-picker__meta">
                      {s.remaining > 0 ? `Còn ${s.remaining} chỗ` : 'Hết chỗ'}
                      {s.minParticipants ? ` · Cần tối thiểu ${s.minParticipants} người` : ''}
                    </span>
                    {priceText(s.price) && (
                      <span className="slot-picker__price">
                        {priceText(s.price)}
                        {s.price.markdown ? ' · Giá giảm' : ''}
                      </span>
                    )}
                  </label>
                  {onWaitlist && signedIn && s.remaining === 0 &&
                    (waitlisted.has(s.slotId) ? (
                      <p className="slot-picker__waiting">
                        <Icon name="clock-outline" /> Đang chờ chỗ
                      </p>
                    ) : (
                      askSlotId === s.slotId ? (
                        <div className="slot-picker__group" role="group" aria-label={`Số người chờ chỗ ${clock(s.startsAt)}–${clock(s.endsAt)}`}>
                          <span id={`${ids}-group-${s.slotId}`}>Số người trong nhóm</span>
                          <div className="stepper" role="group" aria-labelledby={`${ids}-group-${s.slotId}`}>
                            <button type="button" className="stepper__button" aria-label="Giảm số người" onClick={() => setGroupSize((n) => Math.max(n - 1, 1))} disabled={groupSize <= 1 || waitlistBusySlotId !== null}>
                              <Icon name="minus" />
                            </button>
                            <output className="stepper__value" aria-live="polite">
                              {groupSize}
                            </output>
                            <button type="button" className="stepper__button" aria-label="Tăng số người" onClick={() => setGroupSize((n) => Math.min(n + 1, WAITLIST_GROUP_MAX))} disabled={groupSize >= WAITLIST_GROUP_MAX || waitlistBusySlotId !== null}>
                              <Icon name="plus" />
                            </button>
                          </div>
                          <button type="button" className="button button--primary" aria-label={`Xác nhận chờ chỗ ${clock(s.startsAt)}–${clock(s.endsAt)}`} disabled={waitlistBusySlotId !== null} onClick={() => onWaitlist(s, groupSize)}>
                            {waitlistBusySlotId === s.slotId ? 'Đang đăng ký…' : 'Xác nhận chờ chỗ'}
                          </button>
                          <button type="button" className="button" disabled={waitlistBusySlotId !== null} onClick={() => setAskSlotId(null)}>
                            Quay lại
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="button button--secondary slot-picker__waitlist" aria-label={`Báo khi có chỗ ${clock(s.startsAt)}–${clock(s.endsAt)}`} disabled={waitlistBusySlotId !== null} onClick={() => { setAskSlotId(s.slotId); setGroupSize(1); }}>
                          Báo khi có chỗ
                        </button>
                      )
                    ))}
                  </div>
                ))}
              </div>
              {waitlistProblem && (
                <p className="slot-picker__problem" role="alert">
                  {waitlistProblem}
                </p>
              )}
            </div>
          </>
        )}
        {canWiden && query.data && (
          <button type="button" className="button slot-picker__widen" onClick={() => setDays(MAX_WINDOW_DAYS)}>
            Xem ngày khác
          </button>
        )}

        {slot && fixedQuantity === null && (
          <div className="slot-picker__quantity">
            <span id={`${ids}-qty`}>Số lượng</span>
            <div className="stepper" role="group" aria-labelledby={`${ids}-qty`}>
              <button type="button" className="stepper__button" aria-label="Giảm số lượng" onClick={() => setQuantity((q) => Math.max(q - 1, 1))} disabled={quantity <= 1 || busy}>
                <Icon name="minus" />
              </button>
              <output className="stepper__value" aria-live="polite">
                {quantity}
              </output>
              <button type="button" className="stepper__button" aria-label="Tăng số lượng" onClick={() => setQuantity((q) => Math.min(q + 1, limit))} disabled={quantity >= limit || busy}>
                <Icon name="plus" />
              </button>
            </div>
          </div>
        )}

        {problem && (
          <p className="slot-picker__problem" role="alert">
            {problem}
          </p>
        )}

        <div className="confirm-dialog__actions">
          <button type="button" ref={cancelRef} className="button" onClick={onCancel}>
            Đóng
          </button>
          {signedIn ? (
            <button type="button" className="button button--primary" disabled={!ready} onClick={() => onConfirm({ slotId: slot.slotId, quantity: chosenQuantity })}>
              {busy ? busyLabel : confirmLabel}
            </button>
          ) : (
            signIn
          )}
        </div>
      </div>
    </dialog>
  );
}
