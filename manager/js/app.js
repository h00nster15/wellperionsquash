// Wellperion Squash manager — views, forms and routing. No build step.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toISOString().slice(0, 10);
  // Members whose 유효기간 ends within EXPIRY_DAYS while sessions are still left: those sessions
  // are about to lapse, so they are worth a call. Shown on the Dashboard and as a Customers chip.
  const EXPIRY_DAYS = 7; // keep in step with EXPIRY.days in apps-script/Expiry.gs (the daily e-mail)
  const expiryWindow = () => ({ min: today(), max: new Date(Date.now() + EXPIRY_DAYS * 864e5).toISOString().slice(0, 10) });
  const expiringSoon = (c) => { const w = expiryWindow(); return typeof c.sessionsLeft === 'number' && c.sessionsLeft > 0 && !!c.validUntil && c.validUntil >= w.min && c.validUntil <= w.max; };
  const daysUntil = (d) => Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
  const fmtDate = (d) => (d ? d : '—');

  // ---------- Schemas: drive both tables and edit dialogs ----------
  const SEGMENTS = ['lead', 'member', 'lapsed', 'junior', 'corporate', 'sponsor'];
  const CUSTOMER_STATUS = ['new', 'contacted', 'trial-booked', 'active', 'at-risk', 'lapsed', 'opted-out'];
  const CAMPAIGN_STATUS = ['planned', 'live', 'paused', 'done'];
  // The 문의 sheet's 상태 / 담당 lists (Inquiries.gs INQ_STATUS / INQ_STAFF) and what each 상태 means here.
  const INQ_STATUS = ['미정', '컨택중', '부재중·문자', 'OT/체험 예약', '등록', '보류/종료'];
  const INQ_STAFF = ['이상훈', '박상현', '이우성', '유승용', '양승문'];
  const INQ_STATUS_APP = { 미정: 'new', 컨택중: 'contacted', '부재중·문자': 'contacted', 'OT/체험 예약': 'trial-booked', 등록: 'active', '보류/종료': 'lapsed' };
  const CALL_OUTCOMES = ['booked', 'callback', 'info-sent', 'not-interested', 'opt-out', 'no-answer'];
  const EVENT_TYPES = ['league', 'tournament', 'open-day', 'social', 'corporate', 'coaching-clinic'];
  const EVENT_STATUS = ['idea', 'planned', 'open', 'full', 'done', 'cancelled'];
  // Social plan (Social tab). Two accounts, two scopes (owner's rule, 2026-09-25):
  //   @glass_court + 네이버 블로그 — everything.
  //   @wellperion_squash — US squash, and events held at Wellperion. Nothing else.
  // A row with 웰페리온 교차 게시 ticked goes to both; the tab counts them.
  // Training Sessions and the Tournament Series were cancelled (2026-09-25); the
  // only event on the books is 웰림픽 스쿼시컵 in November.
  const POST_STATUS = ['idea', 'draft', 'scheduled', 'posted', 'dropped'];
  const POST_CHANNELS = ['Instagram @glass_court', 'Instagram @wellperion_squash', 'Naver blog', 'YouTube Shorts'];
  const PILLARS = [
    { k: 'science', label: 'Science of Squash', share: 30, color: '#1f2a6b', job: '근거로 설명하는 프로 — 권위' },
    { k: 'junior', label: '주니어 · 미국 진학', share: 25, color: '#7fa8d9', job: 'WSC 학부모 · 미국 스쿼시 — 성장 (웰페리온 계정 교차)' },
    { k: 'tactics', label: '기본 전술', share: 20, color: '#3f57a8', job: '저장되는 짧은 릴스 — 도달' },
    { k: 'event', label: '웰페리온 행사', share: 10, color: '#a9c6e8', job: '웰림픽 스쿼시컵 (11월) — 전환 (웰페리온 계정 교차)' },
    { k: 'member', label: '회원 이야기', share: 10, color: '#c8102e', job: '재등록의 이유 — 신뢰 (서면 동의)' },
    { k: 'facility', label: '웰페리온 시설', share: 5, color: '#8c94a3', job: '한남동 2,900평 — 신뢰도' },
  ];
  const PILLAR_KEYS = PILLARS.map((p) => p.k);
  const pillarOf = (k) => PILLARS.find((p) => p.k === k) || { label: k || '—', color: '#8c94a3', job: '' };
  /** Only these belong on @wellperion_squash: US squash, and events at Wellperion. */
  const WELLPERION_OK = new Set(['junior', 'event']);

  const schemas = {
    customers: {
      title: 'Customer',
      fields: [
        { k: 'firstName', label: 'First name', required: true },
        { k: 'lastName', label: 'Last name' },
        { k: 'email', label: 'Email', type: 'email' },
        { k: 'phone', label: 'Phone (연락처)', type: 'tel' },
        { k: 'guardianName', label: 'Guardian (보호자명)' },
        { k: 'guardianPhone', label: 'Guardian phone (보호자 연락처)', type: 'tel' },
        { k: 'segment', label: 'Segment', type: 'select', options: SEGMENTS, def: 'lead' },
        { k: 'status', label: 'Status', type: 'select', options: CUSTOMER_STATUS, def: 'new' },
        { k: 'source', label: 'Source (walk-in, instagram, referral…)' },
        { k: 'joined', label: 'Joined / registered (등록일자)', type: 'date', def: today },
        { k: 'validUntil', label: 'Valid until (유효기간)', type: 'date' },
        { k: 'sessionsTotal', label: 'Sessions registered (등록회수)', type: 'number' },
        { k: 'sessionsCarried', label: 'Sessions at month start (총 잔여세션)', type: 'number' },
        { k: 'sessionsThisMonth', label: 'Sessions done this month (당월 강습 진행 세션)', type: 'number' },
        { k: 'sessionsLeft', label: 'Sessions remaining (잔여 세션)', type: 'number' },
        { k: 'payment', label: 'Payment (결제 금액)' },
        { k: 'registration', label: 'Registration (등록분류: 신규/재등록)' },
        { k: 'lessonType', label: '레슨구분 (auto: 이름에 "단체" → 단체레슨)' },
        { k: 'coach', label: 'Coach in charge (담당강사 · 담당자)' },
        { k: 'consentMarketing', label: 'Marketing consent', type: 'checkbox' },
        { k: 'consentCalls', label: 'Call consent', type: 'checkbox' },
        { k: 'consentSms', label: 'SMS consent (문자 수신동의)', type: 'checkbox' },
        { k: 'nextFollowUp', label: 'Next follow-up', type: 'date' },
        { k: 'inqMessage', label: '문의 내용', type: 'textarea', full: true, when: (r) => inquired(r) },
        { k: 'inqMemo', label: '비고', type: 'textarea', full: true, when: (r) => inquired(r) },
        { k: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
    },
    campaigns: {
      title: 'Campaign',
      fields: [
        { k: 'name', label: 'Name', required: true, full: true },
        { k: 'status', label: 'Status', type: 'select', options: CAMPAIGN_STATUS, def: 'planned' },
        { k: 'owner', label: 'Owner' },
        { k: 'start', label: 'Start', type: 'date', def: today },
        { k: 'end', label: 'End', type: 'date' },
        { k: 'goal', label: 'Goal (measurable)', full: true },
        { k: 'audience', label: 'Audience segments', placeholder: 'lead, lapsed' },
        { k: 'channels', label: 'Channels', placeholder: 'instagram, calls, email' },
        { k: 'budget', label: 'Budget', type: 'number' },
        { k: 'target', label: 'Target bookings', type: 'number' },
        { k: 'notes', label: 'Notes / learnings', type: 'textarea', full: true },
      ],
    },
    calls: {
      title: 'Call',
      fields: [
        { k: 'date', label: 'Date', type: 'date', def: today, required: true },
        { k: 'caller', label: 'Caller' },
        { k: 'customerId', label: 'Customer', type: 'select', optionsFrom: 'customers', required: true },
        { k: 'campaignId', label: 'Campaign', type: 'select', optionsFrom: 'campaigns', allowEmpty: true },
        { k: 'outcome', label: 'Outcome', type: 'select', options: CALL_OUTCOMES, def: 'no-answer' },
        { k: 'callbackDate', label: 'Callback date', type: 'date' },
        { k: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
    },
    events: {
      title: 'Event',
      fields: [
        { k: 'name', label: 'Name', required: true, full: true },
        { k: 'type', label: 'Type', type: 'select', options: EVENT_TYPES, def: 'social' },
        { k: 'status', label: 'Status', type: 'select', options: EVENT_STATUS, def: 'idea' },
        { k: 'date', label: 'Date', type: 'date', required: true },
        { k: 'time', label: 'Time', type: 'time' },
        { k: 'venue', label: 'Venue' },
        { k: 'owner', label: 'Owner' },
        { k: 'capacity', label: 'Capacity', type: 'number' },
        { k: 'registered', label: 'Registered', type: 'number' },
        { k: 'price', label: 'Price', type: 'number' },
        { k: 'campaignId', label: 'Campaign', type: 'select', optionsFrom: 'campaigns', allowEmpty: true },
        { k: 'notes', label: 'Notes / checklist', type: 'textarea', full: true },
      ],
    },
    kpi: {
      title: '월간 지표',
      fields: [
        { k: 'month', label: 'Month (YYYY-MM)', required: true, def: () => today().slice(0, 7), placeholder: '2026-09' },
        { k: 'igFollowers', label: '인스타 팔로워', type: 'number' },
        { k: 'igReach', label: '인스타 도달 (30일)', type: 'number' },
        { k: 'igSaves', label: '저장 수', type: 'number' },
        { k: 'igProfile', label: '프로필 조회', type: 'number' },
        { k: 'igDms', label: 'DM · 문의', type: 'number' },
        { k: 'blogVisits', label: '블로그 방문 (30일) — 네이버는 API가 없어 직접 입력', type: 'number' },
        { k: 'bookings', label: '세션 · 체험 예약 (인스타/블로그發)', type: 'number' },
        { k: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
    },
    posts: {
      title: 'Post',
      fields: [
        { k: 'date', label: 'Date (게시 예정일)', type: 'date', def: today, required: true },
        { k: 'channel', label: 'Channel', type: 'select', options: POST_CHANNELS, def: 'Instagram' },
        { k: 'pillar', label: 'Pillar (콘텐츠 필러)', type: 'select', options: PILLAR_KEYS, def: 'science' },
        { k: 'status', label: 'Status', type: 'select', options: POST_STATUS, def: 'idea' },
        { k: 'title', label: 'Title KR (한국어 제목)', required: true, full: true },
        { k: 'titleEn', label: 'Title EN', full: true },
        { k: 'format', label: 'Format (릴스 30초 / 카드뉴스 7장 …)', full: true },
        { k: 'cta', label: 'CTA (가격은 쓰지 않습니다)' },
        { k: 'wellperion', label: '@wellperion_squash 에도 게시 (미국 스쿼시 · 웰페리온 행사만)', type: 'checkbox', full: true },
        { k: 'blocker', label: 'Blocked by (없으면 비워 둠)', placeholder: '세션 #2 날짜' },
        { k: 'notes', label: 'Notes — 원고 · 촬영 · 디자인 상태', type: 'textarea', full: true },
      ],
    },
  };

  // ---------- Generic dialog ----------
  const dlg = $('#dlg'), dlgForm = $('#dlg-form'), dlgFields = $('#dlg-fields');
  let dlgState = null;

  function openDialog(col, rec) {
    const schema = schemas[col];
    const isNew = !rec;
    rec = rec ? { ...rec } : {};
    dlgState = { col, rec };
    $('#dlg-title').textContent = (isNew ? 'New ' : 'Edit ') + schema.title;
    $('#dlg-delete').hidden = isNew;
    $('#dlg-delete').textContent = 'Delete';
    dlgFields.innerHTML = schema.fields.filter((f) => !f.when || f.when(rec)).map((f) => {
      const val = rec[f.k] ?? (typeof f.def === 'function' ? f.def() : f.def) ?? '';
      const cls = f.full ? 'full' : '';
      const req = f.required ? 'required' : '';
      if (f.type === 'select') {
        let opts = f.options
          ? f.options.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')
          : Store.list(f.optionsFrom).map((r) => `<option value="${esc(r.id)}" ${r.id === val ? 'selected' : ''}>${esc(labelOf(f.optionsFrom, r))}</option>`).join('');
        if (f.allowEmpty || (f.optionsFrom && !val)) opts = `<option value="">—</option>` + opts;
        return `<label class="${cls}">${esc(f.label)}<select name="${f.k}" ${req}>${opts}</select></label>`;
      }
      if (f.type === 'textarea') return `<label class="${cls}">${esc(f.label)}<textarea name="${f.k}">${esc(val)}</textarea></label>`;
      if (f.type === 'checkbox') return `<label class="${cls}"><span>${esc(f.label)}</span><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}></label>`;
      return `<label class="${cls}">${esc(f.label)}<input type="${f.type || 'text'}" name="${f.k}" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" ${req}></label>`;
    }).join('');
    // 웰페리온 회원 DB rows: the squash follow-up block. What is typed here is also sent to
    // the Apps Script (스쿼시 접촉 tab of the mirror) so every computer sees it after Sync.
    if (col === 'customers' && rec.clubSyncedAt) {
      $('#dlg-title').textContent = '클럽 회원 · ' + labelOf('customers', rec);
      dlgFields.innerHTML = `
        <div class="full" style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><strong>스쿼시 접촉 · 웰페리온 회원 DB</strong><span style="font-size:12px;color:var(--muted)">${[rec.memberNo && '회원번호 ' + rec.memberNo, rec.clubType, rec.clubPlan, rec.phone].filter(Boolean).map(esc).join(' · ')}</span></div>
        <label>스쿼시 담당자<input name="squashCoach" value="${esc(rec.squashCoach || '')}" placeholder="예: 이상훈"></label>
        <label>회원권${typeof rec.clubDaysLeft === 'number' ? ` (${rec.clubDaysLeft < 0 ? '만료 ' + Math.abs(rec.clubDaysLeft) + '일' : rec.clubDaysLeft + '일 남음'})` : ''}<input value="${esc([rec.clubStart, rec.clubEnd].filter(Boolean).join(' ~ ') || '—')}" disabled></label>
        <div class="full" style="font-size:12px;color:var(--muted)">지금까지의 스쿼시 Contact 기록${contactLog(rec.squashContact)}</div>
        <label class="full">새 접촉 기록 — 저장하면 오늘 날짜(${today()})로 위 기록에 추가되고 시트 "스쿼시 접촉" 탭에 기록됩니다<textarea name="clubEntry" placeholder="예: 전화 부재중, 문자 남김 / 체험 레슨 9/25 예약"></textarea></label>
        <div class="full" id="club-note-status" style="font-size:12px;color:var(--bad)" hidden></div>
        <div class="full" style="border-top:1px solid var(--line);margin:6px 0 0"></div>
        <div class="full" style="font-size:12px;color:var(--muted)">앱 내부 정보 (시트에는 저장되지 않음)</div>` + dlgFields.innerHTML;
    }
    // Inquiries (문의-주니어 / 문의-시니어): log a contact. It is written into that row of the
    // 문의 tab (연락 기록, 최근 연락일, 상태, 담당, 다음 연락 예정), so every computer sees it
    // after Sync and 문의 DB 가져오기 keeps it.
    if (col === 'customers' && isLead(rec)) {
      $('#dlg-title').textContent = '문의 · ' + labelOf('customers', rec);
      const staff = [...new Set(INQ_STAFF.concat(rec.coach ? [rec.coach] : []))];
      dlgFields.innerHTML = `
        <div class="full" style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><strong>문의 연락 기록</strong><span style="font-size:12px;color:var(--muted)">${[rec.inqDate && '접수 ' + rec.inqDate, rec.inqProgram, rec.phone || rec.guardianPhone, rec.segmentLabel].filter(Boolean).map(esc).join(' · ')}</span></div>
        ${rec.inqMessage ? `<div class="full" style="font-size:13px">${esc(rec.inqMessage)}</div>` : ''}
        <div class="full" style="font-size:12px;color:var(--muted)">지금까지의 연락 기록${rec.inqFirstContact ? ` (최초 ${esc(rec.inqFirstContact)}${rec.lastContact ? ' · 최근 ' + esc(rec.lastContact) : ''})` : ''}${contactLog(rec.inqLog)}</div>
        <label class="full">새 연락 기록 — 저장하면 오늘 날짜(${today()})로 추가되고 문의 시트의 연락 기록 · 최근 연락일에 기록됩니다<textarea name="inqEntry" placeholder="예: 전화 — 체험 10/18 토 2시 예약 / 부재중, 문자 남김"></textarea></label>
        <label>상태<select name="inqStatus"><option value="">— 그대로 —</option>${INQ_STATUS.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
        <label>담당<select name="inqStaff"><option value="">—</option>${staff.map((x) => `<option ${x === rec.coach ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label>다음 연락 예정<input type="date" name="inqNext" value="${esc(rec.nextFollowUp || '')}"></label>
        <div class="full" id="inq-note-status" style="font-size:12px;color:var(--bad)" hidden></div>
        <div class="full" style="border-top:1px solid var(--line);margin:6px 0 0"></div>
        <div class="full" style="font-size:12px;color:var(--muted)">앱 내부 정보 (시트에는 저장되지 않음)</div>` + dlgFields.innerHTML;
    }
    dlgState.prevNext = rec.nextFollowUp || '';
    dlg.showModal();
  }

  dlgForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (dlgState.onSave) { if (dlgState.onSave() !== false) { dlg.close(); render(); } return; }
    const { col, rec } = dlgState;
    const orig = { ...rec };
    for (const f of schemas[col].fields) {
      const el = dlgForm.elements[f.k];
      if (!el) continue;
      if (f.type === 'checkbox') rec[f.k] = el.checked;
      else if (f.type === 'number') rec[f.k] = el.value === '' ? null : Number(el.value);
      else rec[f.k] = el.value.trim();
    }
    // Fields changed by hand here are not overwritten by the next Sync (Sheets.fill skips localEdits).
    if (col === 'customers') {
      const changed = schemas.customers.fields.map((f) => f.k).filter((k) => dlgForm.elements[k] && String(orig[k] ?? '') !== String(rec[k] ?? ''));
      if (changed.length) rec.localEdits = Array.from(new Set([...(rec.localEdits || []), ...changed]));
    }
    // Club member: push 담당자 / new contact entry to the sheet first; keep the dialog
    // open with the error if Google cannot be reached, so nothing typed is lost.
    let clubCall = null;
    if (col === 'customers' && rec.clubSyncedAt && dlgForm.elements.clubEntry) {
      const coach = dlgForm.elements.squashCoach.value.trim();
      const entry = dlgForm.elements.clubEntry.value.trim();
      if (entry || coach !== (rec.squashCoach || '')) {
        const status = $('#club-note-status'), saveBtn = dlgForm.querySelector('button[type=submit]');
        status.hidden = true; saveBtn.disabled = true; saveBtn.textContent = '시트에 저장 중…';
        try {
          await saveClubNote(rec, coach, entry);
        } catch (err) {
          status.textContent = '⚠ 시트에 저장하지 못했습니다: ' + err.message + ' — 다시 시도하거나 취소하세요.';
          status.hidden = false; saveBtn.disabled = false; saveBtn.textContent = 'Save';
          return;
        }
        saveBtn.disabled = false; saveBtn.textContent = 'Save';
        rec.squashCoach = coach;
        if (entry) rec.squashContact = [rec.squashContact || '', `${today()} ${entry}`].filter(Boolean).join('\n');
        if (entry) clubCall = { date: today(), caller: coach, customerId: rec.id, campaignId: '', outcome: callOutcomeOf(entry), callbackDate: '', notes: entry, source: 'squash-contact' };
      }
    }
    if (col === 'customers' && isLead(rec) && dlgForm.elements.inqEntry) {
      const entry = dlgForm.elements.inqEntry.value.trim();
      const status = dlgForm.elements.inqStatus.value;
      const staff = dlgForm.elements.inqStaff.value;
      const next = dlgForm.elements.inqNext.value;
      if (entry || status || staff !== (rec.coach || '') || next !== (dlgState.prevNext || '')) {
        const msg = $('#inq-note-status'), saveBtn = dlgForm.querySelector('button[type=submit]');
        msg.hidden = true; saveBtn.disabled = true; saveBtn.textContent = '시트에 저장 중…';
        let j;
        try {
          j = await postToScript('leads', { action: 'inquiry-contact', date: rec.inqDate || '', phone: rec.phone || rec.guardianPhone || '', name: labelOf('customers', rec), entry, status, staff, next });
        } catch (err) {
          msg.textContent = '⚠ 문의 시트에 저장하지 못했습니다: ' + err.message + ' — 다시 시도하거나 취소하세요.';
          msg.hidden = false; saveBtn.disabled = false; saveBtn.textContent = 'Save';
          return;
        }
        saveBtn.disabled = false; saveBtn.textContent = 'Save';
        rec.inqLog = j.log;
        if (j.lastContact) rec.lastContact = j.lastContact;
        if (j.firstContact) rec.inqFirstContact = j.firstContact;
        if (staff) rec.coach = staff;
        rec.nextFollowUp = next;
        if (status) rec.status = INQ_STATUS_APP[status] || rec.status;
      }
    }
    Store.upsert(col, rec);
    if (col === 'calls') syncCustomerFromCall(rec);
    if (clubCall) { Store.upsert('calls', clubCall); syncCustomerFromCall(clubCall); } // 스쿼시 contact → Call log too
    dlg.close();
    render();
  });
  // Text on a club member that belongs in the 스쿼시 Contact log but is not there yet:
  // the 회원 DB's 비고 (clubNote — stays in the DB, so "moved" = copied) and the app's
  // local Notes field. Lines already present in the log are skipped.
  function clubNoteToMove(c) {
    if (!c.clubSyncedAt) return [];
    const have = String(c.squashContact || '');
    return [c.clubNote, c.notes].map((t) => String(t || '').replace(/\r/g, '').trim()).filter((t) => t && !have.includes(t));
  }
  async function moveClubNotes(btn) {
    const pending = Store.list('customers').map((c) => ({ c, texts: clubNoteToMove(c) })).filter((x) => x.texts.length);
    if (!pending.length) return;
    if (!confirm(`${pending.length}명의 비고/Notes 내용을 스쿼시 Contact 기록으로 복사하고 시트 "스쿼시 접촉" 탭에 저장합니다.\n(앱의 Notes 칸은 비워지고, 회원 DB의 비고는 그대로 남습니다.) 진행할까요?`)) return;
    const label = btn.textContent; btn.disabled = true;
    let done = 0; const errors = [];
    for (const { c, texts } of pending) {
      btn.textContent = `저장 중… ${done + 1}/${pending.length}`;
      const entry = texts.join('\n');
      try {
        await saveClubNote(c, c.squashCoach || '', entry);
        c.squashContact = [c.squashContact || '', /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})(\s|$)/.test(entry) ? entry : `${today()} ${entry}`].filter(Boolean).join('\n');
        c.notes = '';
        Store.upsert('customers', c); done++;
      } catch (err) { errors.push(`${labelOf('customers', c)}: ${err.message}`); if (/doPost|배포/.test(err.message)) break; }
    }
    await clubContactsToCalls(); // the copied notes land in the Call log too
    btn.disabled = false; btn.textContent = label;
    alert(`${done}건 옮김${errors.length ? `\n\n실패:\n${errors.join('\n')}` : ''}`);
    render();
  }
  // POST { action: 'club-note' } to the Apps Script behind the 웰페리온 회원 DB source
  // (same /exec URL + token as the reads; a text/plain body avoids a CORS preflight).
  async function saveClubNote(rec, coach, entry) {
    return postToScript('clubdb', { action: 'club-note', memberNo: rec.memberNo || '', name: labelOf('customers', rec), phone: rec.phone || '', squashCoach: coach, entry });
  }
  // POST to the Apps Script behind a source of this kind (else any Apps Script source with a token).
  async function postToScript(kind, payload) {
    const srcs = Store.settings().sheet.sources || [];
    const isScript = (x) => /script\.google\.com\/macros\//.test(x.url || '');
    const src = srcs.find((x) => x.kind === kind && isScript(x)) || srcs.find((x) => isScript(x) && x.token) || srcs.find((x) => x.token);
    if (!src) throw new Error('Apps Script 소스가 없습니다 (Google Sheet 설정 확인).');
    const exec = src.url.split('?')[0];
    const body = Object.assign({ token: tokenFor(src.url, src.token) }, payload);
    let res;
    try { res = await fetch(exec, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' }); }
    catch (err) { throw new Error('Google에 연결할 수 없습니다 (' + err.message + ')'); }
    const text = await res.text();
    let j; try { j = JSON.parse(text); } catch (err) { throw new Error(/doPost/.test(text) ? 'Apps Script에 doPost가 없습니다 — Code.gs / ClubNotes.gs를 최신으로 배포하세요.' : 'Apps Script 응답을 읽을 수 없습니다 (' + res.status + ')'); }
    if (!j.ok) throw new Error(j.error || 'unknown error');
    return j;
  }
  $('#dlg-cancel').onclick = () => dlg.close();
  $('#dlg-delete').onclick = () => {
    if (dlgState.onDelete) { if (dlgState.onDelete() !== false) { dlg.close(); render(); } return; }
    if (!confirm('Delete this record? This cannot be undone.')) return;
    Store.remove(dlgState.col, dlgState.rec.id);
    dlg.close();
    render();
  };

  // ---------- Google Sheet source (Customers) ----------
  // Each column: k (field), h (header), f (cell html), t (type: text | enum | num | date —
  // drives the filter control and sort order), v (raw value used for sorting/filtering).
  const daysLeftHtml = (c) => typeof c.clubDaysLeft === 'number' ? `<span class="${c.clubDaysLeft < 0 ? 'pill bad' : c.clubDaysLeft <= 30 ? 'pill warn' : 'pill ok'}">${c.clubDaysLeft < 0 ? '만료 ' + Math.abs(c.clubDaysLeft) + '일' : c.clubDaysLeft + '일 남음'}</span>` : '—';
  const num = (x) => { const n = Number(String(x ?? '').replace(/[^\d.-]/g, '')); return String(x ?? '').trim() === '' || isNaN(n) ? null : n; };
  const consentIcons = (c) => [c.consentSms && '💬', c.consentCalls && '☎', c.consentMarketing && '✉'].filter(Boolean).join(' ');
  // Inquiry outcome, set by hand in the 문의 list. Until someone picks one it follows the sheet's
  // 상태 (등록 → success, 보류/종료 → loss, anything else → in contact); Sync never overwrites a pick.
  const LEAD_STATUS = ['in contact', 'success', 'loss'];
  // The sheet's guess reads "등록" anywhere in the log, so "미등록", "등록예정", "시작일 조율중" are not a success yet.
  const leadStatusOf = (c) => c.leadStatus || (c.inqLabel && c.source !== 'inquiry' ? 'success' : // a member from a lesson sheet already signed up
['lapsed', 'opted-out'].includes(c.status) || /미등록/.test(c.inqLog || '') ? 'loss' : c.status === 'active' && !/예정|조율|상담|문의/.test(c.inqLog || '') ? 'success' : 'in contact');
  const leadStatusSelect = (c) => { const v = leadStatusOf(c); return `<select class="lead-status pill ${pillClass(v)}" data-id="${esc(c.id)}" title="Status 변경">${LEAD_STATUS.map((x) => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('')}</select>`; };
  // 전환 리포트: inquiries by month / by coach → success, loss, still in contact; plus the 미등록 reasons.
  // Works on the rows the 문의 list currently shows, so the column filters (구분, 담당…) narrow it too.
  const lossReason = (c) => { const m = String(c.inqLog || '').match(/미등록\s*사유\s*[:：]\s*([^/\n]+)/); return m ? m[1].trim().replace(/\s+/g, ' ') : ''; };
  function conversionReport(rows) {
    if (!rows.length) return '';
    const blank = () => ({ n: 0, success: 0, loss: 0, 'in contact': 0 });
    const tallyBy = (keyOf) => { const m = new Map(); for (const c of rows) { const k = keyOf(c); if (!k) continue; const t = m.get(k) || blank(); t.n++; t[leadStatusOf(c)]++; m.set(k, t); } return m; };
    const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
    const bar = (t) => `<div class="conv-bar" title="success ${t.success} · loss ${t.loss} · in contact ${t['in contact']}"><i class="s" style="width:${(t.success / t.n) * 100}%"></i><i class="l" style="width:${(t.loss / t.n) * 100}%"></i></div>`;
    const tableOf = (label, entries) => `<table class="conv"><thead><tr><th>${label}</th><th>문의</th><th>success</th><th>loss</th><th>in contact</th><th>전환율</th><th></th></tr></thead><tbody>${entries.map(([k, t]) => `<tr><td>${esc(k)}</td><td>${t.n}</td><td>${t.success}</td><td>${t.loss}</td><td>${t['in contact']}</td><td><strong>${pct(t.success, t.n)}</strong></td><td>${bar(t)}</td></tr>`).join('')}</tbody></table>`;
    const months = Array.from(tallyBy((c) => (c.inqDate || '').slice(0, 7)).entries()).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);
    const coaches = Array.from(tallyBy((c) => c.coach || '(미배정)').entries()).sort((a, b) => b[1].n - a[1].n);
    const reasons = new Map(); let lossN = 0;
    for (const c of rows) { if (leadStatusOf(c) !== 'loss') continue; lossN++; const r = lossReason(c) || '(사유 미기재)'; reasons.set(r, (reasons.get(r) || 0) + 1); }
    const topReasons = Array.from(reasons.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const all = blank(); for (const c of rows) { all.n++; all[leadStatusOf(c)]++; }
    return `<details class="conv-report" ${state.convOpen ? 'open' : ''}><summary>전환 리포트 · Conversion — 문의 ${all.n}건 중 success ${all.success} (${pct(all.success, all.n)}) · loss ${all.loss} · in contact ${all['in contact']}</summary>
      <p class="conv-note">전환율 = success ÷ 문의. 위 목록의 필터(구분·담당·Status…)가 그대로 적용되고, Status를 바꾸면 바로 반영됩니다.</p>
      <div class="conv-grid">
        <div class="panel"><h2>월별</h2>${tableOf('월', months)}</div>
        <div class="panel"><h2>담당 강사별</h2>${tableOf('담당', coaches)}</div>
        <div class="panel"><h2>미등록 사유</h2>${topReasons.length ? `<table class="conv"><thead><tr><th>사유</th><th>건</th><th>비율</th></tr></thead><tbody>${topReasons.map(([r, n]) => `<tr><td>${esc(r)}</td><td>${n}</td><td>${pct(n, lossN)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">loss 문의가 아직 없습니다.</p>'}</div>
      </div></details>`;
  }
  const CUSTOMER_COLUMNS = [
    { k: 'name', h: '회원명', t: 'text', v: (c) => labelOf('customers', c), f: (c) => `<strong>${esc(labelOf('customers', c))}</strong>${c.sheetRemovedAt ? ' <span class="pill bad" title="시트에서 삭제된 회원 (통화 기록이 있어 보관)">시트 삭제</span>' : ''}`, always: true },
    { k: 'coach', h: '담당강사', t: 'enum', multi: true, v: (c) => c.coach || '', f: (c) => esc(c.coach) || '—' },
    // 회원구분: show the sheet's wording (일반회원, WSC…) when known; the English segment is kept for filtering.
    { k: 'segment', h: '회원구분', t: 'enum', v: (c) => c.segmentLabel || c.segment || '', f: (c) => (c.segmentLabel ? esc(c.segmentLabel) : pill(c.segment)) },
    { k: 'lessonType', h: '레슨구분', t: 'enum', v: (c) => c.lessonType || Sheets.lessonTypeOf(c), f: (c) => esc(c.lessonType || Sheets.lessonTypeOf(c)) },
    { k: 'status', h: 'Status', t: 'enum', v: (c) => c.status || '', f: (c) => pill(c.status) },
    { k: 'phone', h: '연락처', t: 'text', v: (c) => c.phone || '', f: (c) => esc(c.phone) || '—' },
    { k: 'guardianPhone', h: '보호자 연락처', t: 'text', v: (c) => `${c.guardianPhone || ''} ${c.guardianName || ''}`.trim(), f: (c) => esc(c.guardianPhone) + (c.guardianName ? ` <span style="color:var(--muted)">(${esc(c.guardianName)})</span>` : '') || '—' },
    { k: 'email', h: '이메일', t: 'text', v: (c) => c.email || '', f: (c) => esc(c.email) || '—' },
    { k: 'source', h: 'Source', t: 'enum', v: (c) => c.source || '', f: (c) => esc(c.source) || '—' },
    { k: 'joined', h: '등록일자', t: 'date', v: (c) => c.joined || '', f: (c) => fmtDate(c.joined) },
    { k: 'validUntil', h: '유효기간', t: 'date', v: (c) => c.validUntil || '', f: (c) => fmtDate(c.validUntil) },
    { k: 'sessionsTotal', h: '등록회수', t: 'num', v: (c) => num(c.sessionsTotal), f: (c) => esc(c.sessionsTotal) || '—' },
    { k: 'sessionsCarried', h: '총 잔여세션', t: 'num', v: (c) => num(c.sessionsCarried), f: (c) => esc(c.sessionsCarried) || '—' },
    { k: 'sessionsThisMonth', h: '당월 진행', t: 'num', v: (c) => num(c.sessionsThisMonth), f: (c) => esc(c.sessionsThisMonth) || '—' },
    { k: 'sessionsLeft', h: '잔여 세션', t: 'num', v: (c) => num(c.sessionsLeft), f: (c) => (c.sessionsLeft === 0 ? '<strong style="color:var(--bad)">0</strong>' : esc(c.sessionsLeft) || '—') },
    { k: 'payment', h: '결제 금액', t: 'num', v: (c) => num(c.payment), f: (c) => esc(c.payment) || '—' },
    { k: 'registration', h: '등록분류', t: 'enum', v: (c) => c.registration || '', f: (c) => esc(c.registration) || '—' },
    { k: 'consent', h: '수신동의', t: 'enum', v: consentIcons, f: (c) => consentIcons(c) || '—' },
    { k: 'leadStatus', h: 'Status', t: 'enum', v: leadStatusOf, f: leadStatusSelect },
    { k: 'inqDate', h: '문의 접수일', t: 'date', v: (c) => c.inqDate || '', f: (c) => fmtDate(c.inqDate) },
    { k: 'inqProgram', h: '문의 프로그램', t: 'enum', v: (c) => c.inqProgram || '', f: (c) => esc(c.inqProgram) || '—' },
    { k: 'inqAge', h: '연령대', t: 'enum', v: (c) => c.inqAge || '', f: (c) => esc(c.inqAge) || '—' },
    { k: 'inqAgeText', h: '나이/생년', t: 'text', v: (c) => c.inqAgeText || '', f: (c) => esc(c.inqAgeText) || '—' },
    { k: 'inqMessage', h: '문의 내용', t: 'text', v: (c) => c.inqMessage || '', f: (c) => esc(c.inqMessage) || '—', wrap: true },
    { k: 'inqFirstContact', h: '최초 연락', t: 'date', v: (c) => c.inqFirstContact || '', f: (c) => fmtDate(c.inqFirstContact) },
    { k: 'inqHistory', h: '이전 문의 내역', t: 'text', v: (c) => c.inqHistory || '', f: (c) => contactLog(c.inqHistory), log: true },
    // 웰페리온 회원 DB columns
    { k: 'clubName', h: '회원명', t: 'text', v: (c) => labelOf('customers', c), f: (c) => `<strong>${esc(labelOf('customers', c))}</strong><div class="sub">${[c.memberNo, c.clubType, c.source !== 'clubdb' ? (c.source === 'inquiry' ? '문의 있음' : '레슨 회원') : ''].filter(Boolean).map(esc).join(' · ') || '—'}</div>` },
    { k: 'clubAge', h: '나이', t: 'num', v: (c) => num(c.clubAge), f: (c) => (c.clubAge ? esc(c.clubAge) + '세' : '—') },
    { k: 'clubPlan', h: '회원권', t: 'enum', v: (c) => c.clubPlan || '', f: (c) => `${esc(c.clubPlan) || '—'}${c.clubReg ? `<div class="sub">${esc(c.clubReg)}</div>` : ''}` },
    { k: 'clubStart', h: '시작', t: 'date', v: (c) => c.clubStart || '', f: (c) => fmtDate(c.clubStart) },
    { k: 'clubEnd', h: '종료', t: 'date', v: (c) => c.clubEnd || '', f: (c) => fmtDate(c.clubEnd) },
    { k: 'clubDaysLeft', h: '잔여일', t: 'num', v: (c) => (typeof c.clubDaysLeft === 'number' ? c.clubDaysLeft : null), f: daysLeftHtml },
    { k: 'clubType', h: '회원 구분', t: 'enum', v: (c) => c.clubType || '', f: (c) => esc(c.clubType) || '—' },
    { k: 'clubStaff', h: '담당자', t: 'enum', v: (c) => c.clubStaff || '', f: (c) => esc(c.clubStaff) || '—' },
    { k: 'squashCoach', h: '스쿼시 담당자', t: 'enum', v: (c) => c.squashCoach || '', f: (c) => esc(c.squashCoach) || '—' },
    { k: 'squashContact', h: '스쿼시 Contact', t: 'text', v: (c) => c.squashContact || '', f: (c) => contactLog(c.squashContact), log: true },
    { k: 'clubNotes', h: '비고 · 재등록상담', t: 'text', v: (c) => `${c.clubNote || ''} ${c.clubRenewalNote || ''} ${c.clubEndReason || ''}`.trim(), log: true,
      f: (c) => `<div class="log">${c.clubNote ? `<div>${esc(c.clubNote)}</div>` : ''}${c.clubRenewalNote ? `<div><b>재등록상담${c.clubRenewalDate ? ' ' + esc(c.clubRenewalDate) : ''}</b> ${esc(c.clubRenewalNote)}</div>` : ''}${c.clubEndReason ? `<div class="sub">종료사유: ${esc(c.clubEndReason)}</div>` : ''}${!c.clubNote && !c.clubRenewalNote && !c.clubEndReason ? '—' : ''}</div>` },
    // Compact lead cells: name + facts on a second line; inquiry text + program/wish + earlier inquiries in one cell.
    { k: 'leadName', h: '회원명', t: 'text', v: (c) => labelOf('customers', c), f: (c) => `<strong>${esc(labelOf('customers', c))}</strong><div class="sub">${[c.inqAge, c.inqAgeText, c.inqRegion, c.segmentLabel].filter(Boolean).map(esc).join(' · ') || '—'}</div>` },
    { k: 'inqSummary', h: '문의 내용', t: 'text', v: (c) => `${c.inqProgram || ''} ${c.inqWish || ''} ${c.inqMessage || ''} ${c.inqMemo || ''} ${c.inqHistory || ''}`.trim(), log: true,
      f: (c) => `<div class="log">${c.inqProgram || c.inqWish ? `<div class="sub">${esc([c.inqProgram, c.inqWish].filter(Boolean).join(' · '))}</div>` : ''}${c.inqMessage ? `<div>${esc(c.inqMessage)}</div>` : ''}${c.inqMemo ? `<div class="sub">비고: ${esc(c.inqMemo)}</div>` : ''}${c.inqHistory ? `<div class="sub" title="이전 문의 내역">${String(c.inqHistory).split(/\n+/).map((l) => '↩ ' + esc(l)).join('<br>')}</div>` : ''}${!c.inqMessage && !c.inqHistory && !c.inqProgram && !c.inqMemo ? '—' : ''}</div>` },
    // 연락내용: the contact log, one dated entry per line ("08/28 09:00 …", "9/1 …").
    { k: 'inqLog', h: '연락내용', t: 'text', v: (c) => c.inqLog || '', f: (c) => contactLog(c.inqLog), log: true },
    { k: 'inqRegion', h: '지역', t: 'enum', v: (c) => c.inqRegion || '', f: (c) => esc(c.inqRegion) || '—' },
    { k: 'inqWish', h: '희망 요일/시간', t: 'text', v: (c) => c.inqWish || '', f: (c) => esc(c.inqWish) || '—' },
    { k: 'lastContact', h: '최근 연락', t: 'date', v: (c) => c.lastContact || '', f: (c) => fmtDate(c.lastContact) },
    { k: 'nextFollowUp', h: '다음 연락', t: 'date', v: (c) => c.nextFollowUp || '', f: (c) => fmtDate(c.nextFollowUp) },
    { k: 'notes', h: 'Notes', t: 'text', v: (c) => c.notes || '', f: (c) => esc(c.notes), wrap: true },
  ];

  // ---- Column filters + sorting for the Customers table ----
  // state.colFilters[k]: enum → exact value ('(없음)' = blank); text → substring; num/date → { min, max }.
  const splitMulti = (v) => String(v || '').split(/\s*[,/]\s*/).filter(Boolean);
  const filterActive = (f) => !(f == null || f === '' || (typeof f === 'object' && !f.min && !f.max && f.min !== 0));
  function matchesFilter(col, c, flt) {
    if (!filterActive(flt)) return true;
    const v = col.v(c);
    if (col.t === 'enum') return flt === '(없음)' ? !v : col.multi ? splitMulti(v).includes(flt) : String(v) === flt;
    if (col.t === 'text') return String(v).toLowerCase().includes(String(flt).toLowerCase());
    if (v === null || v === '') return false; // blanks never satisfy a range
    if (col.t === 'num') return (flt.min === '' || flt.min == null || v >= Number(flt.min)) && (flt.max === '' || flt.max == null || v <= Number(flt.max));
    return (!flt.min || v >= flt.min) && (!flt.max || v <= flt.max); // dates: ISO strings compare lexically
  }
  const collator = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });
  function sortRows(rows, cols, ts) {
    const col = cols.find((c) => c.k === ts.sort.k) || cols[0];
    const dir = ts.sort.dir;
    const blank = (v) => v === null || v === '' || v === undefined;
    return rows.slice().sort((a, b) => {
      const va = col.v(a), vb = col.v(b);
      if (blank(va) !== blank(vb)) return blank(va) ? 1 : -1; // blanks at the bottom either way
      if (blank(va)) return 0;
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va), String(vb));
      return r * dir || collator.compare(labelOf('customers', a), labelOf('customers', b));
    });
  }
  // One control per visible column, rendered as a second header row.
  function filterRow(cols, allRows, ts) {
    const fl = ts.colFilters;
    return cols.map((col) => {
      const f = fl[col.k];
      if (col.t === 'enum') {
        const vals = Array.from(new Set(allRows.flatMap((c) => col.multi ? splitMulti(col.v(c)) : [String(col.v(c) || '')]))).filter(Boolean).sort(collator.compare);
        const hasBlank = allRows.some((c) => !col.v(c));
        return `<th><select data-fk="${col.k}" title="${esc(col.h)} 필터"><option value="">전체</option>${vals.map((v) => `<option ${f === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}${hasBlank ? `<option value="(없음)" ${f === '(없음)' ? 'selected' : ''}>(없음)</option>` : ''}</select></th>`;
      }
      if (col.t === 'num') return `<th><span class="range"><input type="number" data-fk="${col.k}" data-part="min" placeholder="최소" value="${esc(f?.min ?? '')}"><input type="number" data-fk="${col.k}" data-part="max" placeholder="최대" value="${esc(f?.max ?? '')}"></span></th>`;
      if (col.t === 'date') return `<th><span class="range"><input type="date" data-fk="${col.k}" data-part="min" title="이후" value="${esc(f?.min ?? '')}"><input type="date" title="이전" data-fk="${col.k}" data-part="max" value="${esc(f?.max ?? '')}"></span></th>`;
      return `<th><input type="search" data-fk="${col.k}" placeholder="검색" value="${esc(f ?? '')}"></th>`;
    }).join('');
  }
  const activeFilters = (ts) => Object.values(ts.colFilters).filter(filterActive).length;
  // Every active filter applies, whether or not its column is currently visible (chips filter hidden fields).
  function applyFilters(rows, ts) {
    for (const [k, flt] of Object.entries(ts.colFilters)) {
      const col = CUSTOMER_COLUMNS.find((c) => c.k === k);
      if (col && filterActive(flt)) rows = rows.filter((c) => matchesFilter(col, c, flt));
    }
    return rows;
  }

  // Headline numbers above the Customers table. Each chip is a shortcut for the
  // matching column filter (click again to clear). Counts are over all customers.
  // Counts are PERSONS: names that differ only by digits or a bracketed suffix
  // ("Augustus1", "김무건(단체)") are one person here, while the list keeps every record.
  const personOf = (c) => { const ph = String(c.phone || '').replace(/\D+/g, ''); return ph.length >= 7 ? 'p:' + ph.slice(-9) : (Sheets.personKey(labelOf('customers', c)) || c.id); };
  const persons = (list) => new Set(list.map(personOf)).size;
  function customerStats(all) {
    const count = (fn) => persons(all.filter(fn));
    const tally = (k, split) => { const m = new Map(); for (const c of all) for (const v of (split ? splitMulti(c[k]) : [c[k] || ''])) if (v) { if (!m.has(v)) m.set(v, new Set()); m.get(v).add(personOf(c)); } for (const [v, set] of m) m.set(v, set.size); return m; };
    const ordered = (m, pref) => pref.filter((v) => m.has(v)).concat(Array.from(m.keys()).filter((v) => !pref.includes(v)).sort(collator.compare));
    const chip = (label, n, k, v) => `<button class="chip ${tbl('members').colFilters[k] === v ? 'on' : ''}" data-chip-k="${esc(k)}" data-chip-v="${esc(v)}" data-chip-t="members" title="${esc(label)} 필터"><span class="n">${n}</span> ${esc(label)}</button>`;
    const coaches = tally('coach', true), regs = tally('registration'), kinds = tally('segmentLabel');
    const lessons = new Map(); for (const c of all) { const v = c.lessonType || Sheets.lessonTypeOf(c); if (!lessons.has(v)) lessons.set(v, new Set()); lessons.get(v).add(personOf(c)); } for (const [v, set] of lessons) lessons.set(v, set.size);
    const group = (title, chips) => chips.length ? `<div class="stat-group"><div class="stat-title">${esc(title)}</div><div class="chips">${chips.join('')}</div></div>` : '';
    const zero = count((c) => c.sessionsLeft === 0);
    const expiring = count(expiringSoon);
    const ef = tbl('members').colFilters, expOn = !!(ef.validUntil && ef.validUntil.max && ef.sessionsLeft && ef.sessionsLeft.min === '1');
    return `<div class="stats">
      <div class="stat-group total"><div class="stat-title">전체 회원</div><div class="big">${persons(all)}<span class="sub">명${persons(all) !== all.length ? ` · 명단 ${all.length}행` : ''}</span></div>${zero ? `<button class="chip warn ${tbl('members').colFilters.sessionsLeft && tbl('members').colFilters.sessionsLeft.max === '0' ? 'on' : ''}" data-chip-k="sessionsLeft" data-chip-v="0" data-chip-t="members" title="잔여 세션 0 필터"><span class="n">${zero}</span> 잔여 세션 0</button>` : ''}${expiring ? `<button class="chip warn ${expOn ? 'on' : ''}" data-chip-k="expiring" data-chip-v="1" data-chip-t="members" title="유효기간이 ${EXPIRY_DAYS}일 안에 끝나는데 잔여 세션이 남은 회원"><span class="n">${expiring}</span> 유효기간 임박</button>` : ''}</div>
      ${group('담당강사', ordered(coaches, ['이상훈', '박상현']).map((v) => chip(v, coaches.get(v), 'coach', v)))}
      ${group('등록분류', ordered(regs, ['신규', '재등록']).map((v) => chip(v, regs.get(v), 'registration', v)))}
      ${group('회원구분', ordered(kinds, ['정회원', '비회원', 'WSC']).map((v) => chip(v, kinds.get(v), 'segment', v)))}
      ${group('레슨구분', ordered(lessons, ['단체레슨', '개인레슨']).map((v) => chip(v, lessons.get(v), 'lessonType', v)))}
    </div>`;
  }
  // Columns of the 문의 (leads) table under Outreach.
  const LEAD_COLUMNS = ['leadName', 'inqDate', 'leadStatus', 'phone', 'coach', 'inqFirstContact', 'nextFollowUp', 'inqSummary', 'inqLog'];
  const CLUB_COLUMNS = ['clubName', 'clubAge', 'clubPlan', 'clubStart', 'clubEnd', 'clubDaysLeft', 'phone', 'squashCoach', 'squashContact', 'clubNotes'];
  // One contact per line. A log written as one long line (older sheets) is split at each date
  // token; a log that already has line breaks (what the app writes) is split only at them, so
  // a date inside an entry ("체험 10/18 예약") stays in its line.
  function contactLog(text) {
    const t = String(text || '').replace(/\r/g, '').trim();
    if (!t) return '—';
    const lines = (t.includes('\n') ? t.split(/\n+/) : t.split(/(?=(?:^|\s)(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})(?:\s|$))/)).map((l) => l.trim()).filter(Boolean);
    return `<div class="log">${lines.map((l) => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})(?:\s+(\d{1,2}:\d{2}))?\s*(.*)$/s);
      return m ? `<div><b>${esc(m[1])}${m[2] ? ' ' + esc(m[2]) : ''}</b> ${esc(m[3])}</div>` : `<div>${esc(l)}</div>`;
    }).join('')}</div>`;
  }
  // Mirrors the 8 columns pulled from the customer sheet (see apps-script/Code.gs COLUMNS).
  const DEFAULT_COLUMNS = ['name', 'segment', 'lessonType', 'joined', 'validUntil', 'sessionsTotal', 'sessionsCarried', 'sessionsThisMonth', 'sessionsLeft', 'payment', 'registration', 'coach'];

  // Several sheets can feed Customers (e.g. one per coach/branch); each has its
  // own URL, token and column mapping. Sync reads them all and merges by
  // email/phone/name. The dialog edits one source at a time (idx); idx ===
  // sources.length means "add a new one".
  function openSheetSettings(idx = 0) {
    const s = Store.settings().sheet;
    const sources = s.sources || [];
    if (typeof idx !== 'number') idx = 0; // called from a click handler
    const isNew = idx >= sources.length;
    const src = isNew ? { name: `Sheet ${sources.length + 1}`, url: '', token: '', mapping: {} } : sources[idx];
    const visible = s.columns || DEFAULT_COLUMNS;
    dlgState = { onSave: () => saveSheetSettings(idx), onDelete: () => removeSheetSource(idx) };
    $('#dlg-title').textContent = isNew && sources.length ? 'Add a Google Sheet source' : 'Google Sheet source';
    $('#dlg-delete').hidden = isNew;
    $('#dlg-delete').textContent = 'Remove this sheet';
    const picker = sources.length ? `<label class="full">Sheet<select id="sheet-pick">${sources.map((x, i) => `<option value="${i}" ${i === idx ? 'selected' : ''}>${esc(x.name || x.url || 'Sheet ' + (i + 1))}</option>`).join('')}<option value="${sources.length}" ${isNew ? 'selected' : ''}>＋ Add another sheet…</option></select></label>` : '';
    const mappingRows = (headers, map) => Sheets.FIELDS.map((f) => `<label>${esc(f.label)}<select name="map:${f.k}"><option value="">— not in sheet —</option>${headers.map((h) => `<option value="${esc(h)}" ${map[f.k] === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('');
    const knownHeaders = Array.from(new Set(Object.values(src.mapping || {})));
    dlgFields.innerHTML = `
      ${picker}
      <label class="full">Name (for your reference, e.g. "Coach A members")<input name="name" value="${esc(src.name || '')}" placeholder="Sheet ${idx + 1}"></label>
      <label class="full">담당강사 — coach in charge of the members in this sheet (shown in the 담당강사 column)<input name="coach" value="${esc(src.coach || '')}" placeholder="e.g. 이상훈"></label>
      <label class="full">시트 종류 · Source kind<select name="kind">
        <option value="members" ${(src.kind || (src.enrichOnly ? 'contacts' : 'members')) === 'members' ? 'selected' : ''}>회원 시트 — members (rows become customers; 담당강사 above applies)</option>
        <option value="contacts" ${(src.kind || (src.enrichOnly ? 'contacts' : 'members')) === 'contacts' ? 'selected' : ''}>연락처 전용 — contact info only: matches people by name, never adds customers</option>
        <option value="clubdb" ${src.kind === 'clubdb' ? 'selected' : ''}>웰페리온 회원 DB — club membership database (enriches matching people; others become 클럽회원 records)</option>
        <option value="leads" ${src.kind === 'leads' ? 'selected' : ''}>문의 시트 — inquiries (status/last contact/notes from the sheet; members are only annotated)</option>
      </select></label>
      <label class="full">문의 구분 표시 — label shown in 회원구분 for inquiries from this sheet (e.g. 문의·주니어)<input name="leadLabel" value="${esc(src.leadLabel || '')}" placeholder="문의·주니어"></label>
      <label class="full">Apps Script web app URL (…/exec) — or a sheet URL shared "Anyone with the link". Another tab of the same mirror: add <code>?gid=&lt;tab gid&gt;</code> to the /exec URL.<input name="url" value="${esc(src.url)}" placeholder="https://script.google.com/macros/s/…/exec?gid=123456" required></label>
      <label class="full">Token (from setToken in Apps Script; leave blank for a public sheet or for another tab of a sheet already configured here)<input name="token" type="password" value="${esc(src.token)}" autocomplete="off"></label>
      <label class="full"><span></span><button type="button" class="ghost" id="btn-load-headers">Load columns from sheet</button></label>
      <div class="full" id="sheet-status" style="font-size:12px;color:var(--muted)"></div>
      <div class="full"><strong style="font-size:12px">Column mapping</strong> <span style="font-size:12px;color:var(--muted)">(sheet column → app field; guessed automatically, adjust as needed)</span></div>
      <div class="full fields" id="map-fields">${mappingRows(knownHeaders, src.mapping || {})}</div>
      <div class="full"><strong style="font-size:12px">Columns shown in the table</strong></div>
      <div class="full" id="col-picks" style="display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px">
        ${CUSTOMER_COLUMNS.map((c) => `<label style="flex-direction:row;align-items:center;gap:5px;color:var(--ink)"><input type="checkbox" name="col:${c.k}" ${c.always ? 'checked disabled' : visible.includes(c.k) ? 'checked' : ''}>${esc(c.h)}</label>`).join('')}
      </div>
      <p class="full" style="font-size:12px;color:var(--muted);margin:0">Read-only: the app never writes to the sheet. Rows sharing an email, phone or name are merged into one customer — across all configured sheets. Setup guide: <code>apps-script/README.md</code>.</p>`;
    const pick = $('#sheet-pick');
    if (pick) pick.onchange = () => { dlg.close(); openSheetSettings(Number(pick.value)); };
    $('#btn-load-headers').onclick = async () => {
      const status = $('#sheet-status');
      status.textContent = 'Loading…';
      try {
        const csv = await Sheets.fetchCSV(dlgForm.elements.url.value, tokenFor(dlgForm.elements.url.value, dlgForm.elements.token.value));
        const { headers, records } = Sheets.toTable(csv);
        const current = readMapping();
        const guess = Sheets.guessMapping(headers);
        // Keep the user's existing choices when the header still exists, but never
        // let two fields end up on the same column (a stale choice loses to the guess).
        const merged = Object.assign({}, guess);
        for (const [k, h] of Object.entries(current)) {
          if (!headers.includes(h)) continue;
          const other = Object.keys(merged).find((x) => x !== k && merged[x] === h);
          if (other && guess[k] && guess[k] !== h) continue; // stale: guess has a better column for k
          if (other) delete merged[other];
          merged[k] = h;
        }
        $('#map-fields').innerHTML = mappingRows(headers, merged);
        status.textContent = `Found ${headers.length} columns and ${records.length} rows: ${headers.join(' · ')}`;
      } catch (err) { status.textContent = '⚠ ' + err.message; status.style.color = 'var(--bad)'; }
    };
    dlg.showModal();
  }
  function readMapping() {
    const map = {};
    for (const f of Sheets.FIELDS) { const el = dlgForm.elements['map:' + f.k]; if (el && el.value) map[f.k] = el.value; }
    return map;
  }
  function saveSheetSettings(idx) {
    const columns = CUSTOMER_COLUMNS.filter((c) => c.always || dlgForm.elements['col:' + c.k].checked).map((c) => c.k);
    const sources = (Store.settings().sheet.sources || []).slice();
    const prev = sources[idx] || { id: Date.now().toString(36) };
    sources[idx] = Object.assign({}, prev, {
      name: dlgForm.elements.name.value.trim() || `Sheet ${idx + 1}`,
      url: dlgForm.elements.url.value.trim(),
      token: dlgForm.elements.token.value.trim(),
      coach: dlgForm.elements.coach.value.trim(),
      kind: dlgForm.elements.kind.value,
      enrichOnly: dlgForm.elements.kind.value === 'contacts',
      leadLabel: dlgForm.elements.leadLabel.value.trim(),
      mapping: readMapping(),
    });
    Store.setSheetSettings({ sources, columns });
  }
  function removeSheetSource(idx) {
    const sources = (Store.settings().sheet.sources || []).slice();
    if (!sources[idx] || !confirm(`Remove "${sources[idx].name || 'this sheet'}" from the sources? Customers already imported stay in the app.`)) return false;
    sources.splice(idx, 1);
    Store.setSheetSettings({ sources });
  }
  const hasIdentity = (map) => map && (map.fullName || map.firstName || map.email || map.phone);
  // Sources that point at the same Apps Script (/exec) share its token, so a
  // second tab (…/exec?gid=…) can be added with the token field left blank.
  function tokenFor(url, token) {
    if (token) return token;
    const base = (u) => String(u || '').split('?')[0];
    const twin = (Store.settings().sheet.sources || []).find((x) => x.token && base(x.url) === base(url));
    return twin ? twin.token : '';
  }
  // The roster tabs move every month (Config.gs → appSources_ picks each coach's newest
  // month tab and the one before it), but the browser used to keep whatever list it got at
  // its first login — so Sync kept reading old tabs and new registrations never arrived.
  // Now every Sync asks the script for the current member sources first. A member source
  // keeps its column mapping when its URL is unchanged, else takes the mapping of the same
  // coach's previous tab (the monthly tabs share one layout). Other sources are untouched.
  async function refreshMemberSources() {
    if (!scriptSource()) return;
    let fresh;
    // Only each coach's current month tab: the script also offers last month's (prevMonth),
    // but the owner wants the Members list to be this month's roster only (2026-09-25).
    try { fresh = ((await socialCall('sources')).sources || []).filter((x) => x.kind === 'members' && x.url && !x.prevMonth); }
    catch (err) { console.warn('member sources not refreshed:', err.message); return; }
    if (!fresh.length) return;
    const now = Store.settings().sheet.sources || [];
    // Roster sources saved without a kind (added in the Google Sheet dialog, or from before
    // kinds existed — e.g. "박상현 회원" on the old mirror tab) count as member sources too,
    // or they survive the swap and fail with "Tab not found".
    const isMember = (x) => x.kind === 'members' || (!x.kind && (!!x.coach || (/회원/.test(x.name || '') && !/DB|문의|연락처/.test(x.name || ''))));
    const oldMembers = now.filter(isMember);
    const token = tokenFor(scriptSource().url, scriptSource().token);
    const members = fresh.map((x, i) => {
      const same = oldMembers.find((o) => o.url === x.url);
      if (same) return Object.assign({}, same, x, { mapping: same.mapping, token: same.token || token });
      const sibling = oldMembers.find((o) => o.coach && o.coach === x.coach && hasIdentity(o.mapping));
      return Object.assign({ id: Date.now().toString(36) + 'm' + i, mapping: sibling ? Object.assign({}, sibling.mapping) : {} }, x, { token });
    });
    Store.setSheetSettings({ sources: members.concat(now.filter((x) => !isMember(x))) });
  }
  // Sync progress: a bar under the page heading, one step per source. Sync re-renders the
  // view only when it is done, so the bar is patched in place meanwhile.
  function syncProgress(btn) {
    const host = (btn && typeof btn.closest === 'function' && btn.closest('.view-head')) || viewEl.firstElementChild; // the post-login Sync passes a stand-in, not a button
    const show = (frac, text) => {
      const old = document.getElementById('sync-progress');
      const html = progressHtml(frac, text, 'Sync 진행', 'sync-progress');
      // The view may have re-rendered since Sync started (host detached) — a missing bar must not abort the sync.
      if (old) old.outerHTML = html; else if (host && host.parentNode) host.insertAdjacentHTML('afterend', html);
    };
    return { show, done: () => { const el = document.getElementById('sync-progress'); if (el) el.remove(); } };
  }
  async function syncFromSheet(btn) {
    const bar = syncProgress(btn);
    bar.show(null, '시트 목록 확인 중…');
    try { return await Store.batch(async () => { await refreshMemberSources(); return syncFromSheetInner(btn, bar); }); }
    finally { bar.done(); }
  }
  async function syncFromSheetInner(btn, bar) {
    const s = Store.settings().sheet;
    const sources = (s.sources || []).filter((x) => x.url);
    if (!sources.length) return openSheetSettings();
    // A source whose mapping never got guessed (its first fetch after login failed):
    // try again now from the live headers before giving up.
    for (const src of sources) {
      if (hasIdentity(src.mapping)) continue;
      try {
        const { headers } = Sheets.toTable(await Sheets.fetchCSV(src.url, tokenFor(src.url, src.token)));
        const m = Sheets.guessMapping(headers);
        if (src.kind === 'leads' || src.kind === 'clubdb') delete m.segment;
        if (src.kind === 'clubdb') delete m.coach;
        if (hasIdentity(m)) { src.mapping = m; Store.setSheetSettings({ sources: (s.sources || []).map((x) => (x.id === src.id ? Object.assign({}, x, { mapping: m }) : x)) }); }
      } catch (e) { console.warn('mapping failed for', src.name, e.message); }
    }
    const bad = sources.findIndex((x) => !hasIdentity(x.mapping));
    if (bad >= 0) { alert(`"${sources[bad].name}": map at least a name, email or phone column first (Load columns).`); return openSheetSettings(bad); }
    // Contact-only sources must not count as "every source succeeded" for pruning unless they ran too — they do run; nothing to change here.
    const label = btn.textContent; btn.disabled = true; btn.textContent = 'Syncing…';
    const total = { rows: 0, unique: 0, collapsed: 0, added: 0, updated: 0, merged: 0, removed: 0, sheets: [], warnings: [] };
    const runAt = new Date().toISOString();
    const errors = [], unreached = [];
    let step = 0;
    for (const src of sources) { // sequential so later sheets merge into customers created by earlier ones
      btn.textContent = `Syncing ${src.name}…`;
      if (bar) bar.show(step / sources.length, `${step + 1} / ${sources.length} · ${src.name}`);
      step++;
      try {
        const csv = await Sheets.fetchCSV(src.url, tokenFor(src.url, src.token));
        const kind = src.kind || (src.enrichOnly ? 'contacts' : 'members');
        const r = Sheets.sync(csv, src.mapping, Store, { coach: kind === 'members' ? (src.coach || '') : '', now: runAt, enrichOnly: kind === 'contacts', leads: kind === 'leads', clubdb: kind === 'clubdb', segmentLabel: src.leadLabel || '문의' });
        if (r.unmatched && r.unmatched.length) total.warnings.push(`${src.name}: ${r.unmatched.length}명은 회원 명단에 없음 — ${r.unmatched.slice(0, 10).join(', ')}${r.unmatched.length > 10 ? '…' : ''}`);
        for (const k of ['rows', 'unique', 'collapsed', 'added', 'updated', 'merged']) total[k] += r[k] || 0;
        total.sheets.push({ name: src.name, ...r });
      } catch (err) {
        errors.push(`${src.name}: ${err.message}`);
        if (/Could not reach Google/.test(err.message)) unreached.push(Sheets.toFetchUrl(src.url, tokenFor(src.url, src.token)));
      }
    }
    if (bar) bar.show(1, '정리 중…');
    // Only prune when every source succeeded — a failed fetch must not look like "everyone left".
    if (total.sheets.length === sources.length && !errors.length) {
      const pr = Sheets.pruneMissing(Store, runAt);
      total.removed = pr.removed; total.keptRemoved = pr.kept;
    }
    if (total.sheets.length) Store.setSheetSettings({ lastSync: new Date().toISOString(), lastResult: total });
    if (errors.length) alert('Sync problems:\n' + errors.join('\n'));
    // A blocked response hides Google's own error page from the app; opened as a page, it shows.
    if (unreached.length && confirm('Google이 보낸 오류 화면을 새 탭에서 열까요? (원인 확인용 — 화면에 뜬 문구를 알려 주세요)')) window.open(unreached[0], '_blank', 'noopener');
    await clubContactsToCalls();
    btn.disabled = false; btn.textContent = label;
    render();
  }

  // Asks the Apps Script to rebuild the 문의-주니어/시니어 tabs from the 웰페리온 문의 DB
  // spreadsheet (buildInquiryTabs), then runs a normal Sync so the leads update here.
  async function rebuildInquiries() {
    const src = (Store.settings().sheet.sources || []).find((x) => /script\.google\.com/.test(x.url || ''));
    if (!src) throw new Error('Google Sheet source (Apps Script URL) is not configured.');
    const u = new URL(src.url); u.search = ''; u.searchParams.set('action', 'rebuild-inquiries'); u.searchParams.set('token', src.token || '');
    const j = await (await fetch(u.toString(), { redirect: 'follow' })).json();
    if (!j.ok) throw new Error(j.error || 'unknown error');
    return j;
  }
  async function importInquiries(btn) {
    const label = btn.textContent; btn.disabled = true; btn.textContent = '문의 DB 읽는 중… (최대 1분)';
    try {
      const j = await rebuildInquiries();
      const tabs = (j.sourceTabs || []).map((t) => `${t.name}: ${t.rows}행`).join(', ');
      const skipped = (j.skippedTabs || []).map((t) => `${t.name}: ${t.rows}행 (열 이름 불일치: ${(t.headers || []).join(' · ')})`).join('\n');
      btn.textContent = label; btn.disabled = false;
      alert(`문의 DB 가져오기 완료\n문의-주니어 ${j.juniors}건 · 문의-시니어 ${j.seniors}건 (총 ${j.inquiries}건, 수기 입력 ${j.kept}칸 유지)\n원본 탭: ${tabs || '-'}${skipped ? `\n⚠ 읽지 못한 탭 (문의 열 이름이 달라 건너뜀):\n${skipped}` : ''}\n\n이제 Sync를 실행합니다.`);
      const syncBtn = $('#btn-sync-leads') || $('#btn-sync');
      if (syncBtn) await syncFromSheet(syncBtn);
    } catch (err) {
      btn.textContent = label; btn.disabled = false;
      alert('문의 DB 가져오기 실패: ' + err.message + '\n(Apps Script가 최신 버전으로 배포되어 있는지 확인하세요: Deploy → New version)');
    }
  }

  // 문의 "전화번호 복사": the filtered list's mobile numbers, one per line, for a mass text.
  // Duplicates (the same number typed differently) and opted-out people are left out.
  let leadPhones = [];
  function phoneList(rows) {
    const seen = new Set(), out = [];
    for (const c of rows) {
      if (c.status === 'opted-out') continue;
      let d = String(c.phone || c.guardianPhone || '').replace(/\D+/g, '');
      if (d.startsWith('82')) d = '0' + d.slice(2);
      if (!/^01\d{8,9}$/.test(d) || seen.has(d)) continue;
      seen.add(d);
      out.push(d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`);
    }
    return out;
  }
  async function copyPhones(btn) {
    const text = leadPhones.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = `${leadPhones.length}개 복사됨 ✓`;
    } catch (e) { // no clipboard access (e.g. http): show them to copy by hand
      dlgState = { onSave: () => true };
      $('#dlg-title').textContent = `전화번호 ${leadPhones.length}개`;
      $('#dlg-delete').hidden = true;
      dlgFields.innerHTML = `<label class="full" style="grid-column:1/-1">전체 선택(Ctrl+A) 후 복사(Ctrl+C)<textarea rows="16" readonly>${esc(text)}</textarea></label>`;
      dlg.showModal();
      dlgFields.querySelector('textarea').select();
    }
  }

  // Dashboard "메일 보내기": the Apps Script mails the 유효기간 임박 list now (Expiry.gs). The same
  // mail also goes out by itself each morning when someone new enters the window.
  async function sendExpiryMail(btn) {
    const src = (Store.settings().sheet.sources || []).find((x) => /script\.google\.com/.test(x.url || ''));
    if (!src) { btn.textContent = 'Apps Script 소스 없음'; return; }
    const u = new URL(src.url); u.search = ''; u.searchParams.set('action', 'expiry-email'); u.searchParams.set('token', tokenFor(src.url, src.token) || '');
    btn.disabled = true; btn.textContent = '보내는 중…';
    try {
      const j = await (await fetch(u.toString(), { redirect: 'follow' })).json();
      if (!j.ok) throw new Error(j.error || 'unknown error');
      btn.textContent = j.sent ? `보냄 → ${j.to} (${j.members}명)` : '보낼 회원 없음';
    } catch (err) { btn.textContent = '실패: ' + err.message; btn.disabled = false; }
  }

  // Read-only view of the SMS_LOG tab kept by apps-script/Sms.gs (fetched via
  // the first Apps Script source with ?action=smslog).
  async function showSmsLog(btn) {
    const src = (Store.settings().sheet.sources || []).find((x) => /script.google.com/.test(x.url || ''));
    if (!src) return;
    const u = new URL(src.url); u.searchParams.set('action', 'smslog');
    const label = btn.textContent; btn.disabled = true; btn.textContent = '불러오는 중…';
    try {
      const { headers, records } = Sheets.toTable(await Sheets.fetchCSV(u.toString(), tokenFor(src.url, src.token)));
      const cols = headers.map((h) => ({ h, f: (r) => esc(r[h]), wrap: h === '메시지' }));
      dlgState = { onSave: () => true };
      $('#dlg-title').textContent = '문자 발송 기록 (SMS_LOG)';
      $('#dlg-delete').hidden = true;
      dlgFields.innerHTML = `<div class="full" style="grid-column:1/-1;max-height:60vh;overflow:auto">${table(cols, records.map((r, i) => ({ id: i, ...r })), null, '아직 발송된 문자가 없습니다. 설정: apps-script/README.md → "Automatic texts".')}</div>`;
      rowHandlers.pop(); // dialog table has no row handler; keep the view's handler list intact
      dlg.showModal();
    } catch (err) { alert('문자 기록을 불러오지 못했습니다: ' + err.message); }
    btn.disabled = false; btn.textContent = label;
  }

  // A logged call updates the customer's last-contact / follow-up / status.
  // Outcome for a call logged from free text (스쿼시 contact entry): a best guess, editable in the Call log.
  const callOutcomeOf = (t) => /수신\s*거부|연락\s*금지/.test(t) ? 'opt-out'
    : /부재|안\s*받|미응답|무응답|음성\s*사서함|연결\s*안|통화\s*(가\s*)?어려|바[빠뻐]/.test(t) ? 'no-answer'
    : /관심\s*없|생각\s*없|할\s*생각\s*없|안\s*하|안한다|괜찮다|거절|미등록|시간이\s*없/.test(t) ? 'not-interested'
    : /예약|등록|오티|\bot\b/i.test(t) ? 'booked'
    : /다시|재연락|콜백|나중|조율|생각해\s*보|고민|고려|스케[줄쥴]\s*보고|일정\s*보고|연락\s*(주|준|한다|하기로|드리)/.test(t) ? 'callback' : 'info-sent';
  // 스쿼시 Contact log (club members) → Call log. One call per dated entry ("2026-09-30 …",
  // "25.08.27 …", "4.13 …", "9/25 …"); undated lines continue the entry above, or stand alone
  // with no date. Idempotent: a call with the same person + date + text is not added twice
  // (that also matches the call the dialog adds right away). Old entries only move lastContact.
  const parseLogDate = (s) => {
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return s;
    m = s.match(/^(\d{2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{1,2})\.?$/) || s.match(/^(\d{2})(\d{2})(\d{2})$/); // 25.08.27 · 26/09/16 · 26. 3. 13. · 260831
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return `20${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})[./](\d{1,2})$/);
    if (!m || +m[1] > 12 || +m[2] > 31) return '';
    const y = +today().slice(0, 4), md = `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    return `${y}-${md}` > today() ? `${y - 1}-${md}` : `${y}-${md}`; // no year: the latest one not in the future
  };
  function contactEntries(text) {
    const out = [];
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      const m = l.match(/^(\d{4}-\d{2}-\d{2}|\d{2}\s*[./]\s*\d{1,2}\s*[./]\s*\d{1,2}\.?|\d{6}|\d{1,2}[./]\d{1,2})(?=\s|$)\s*(.*)$/);
      const date = m ? parseLogDate(m[1]) : '';
      if (date) out.push({ date, notes: m[2].trim() });
      else if (out.length) out[out.length - 1].notes += '\n' + l;
      else out.push({ date: '', notes: l });
    }
    return out.map((e) => ({ date: e.date, notes: e.notes.trim() })).filter((e) => e.notes || e.date); // a bare date = a contact that day
  }
  async function clubContactsToCalls() {
    const have = new Set(Store.list('calls').map((k) => `${k.customerId}|${k.date || ''}|${String(k.notes || '').trim()}`));
    let added = 0;
    await Store.batch(async () => {
      for (const c of Store.list('customers')) {
        if (!c.squashContact) continue;
        let last = '';
        for (const e of contactEntries(c.squashContact)) {
          const key = `${c.id}|${e.date}|${e.notes}`;
          if (e.date > last) last = e.date;
          if (have.has(key)) continue;
          have.add(key);
          Store.upsert('calls', { date: e.date, caller: c.squashCoach || '', customerId: c.id, campaignId: '', outcome: callOutcomeOf(e.notes), callbackDate: '', notes: e.notes, source: 'squash-contact' });
          added++;
        }
        if (last && last <= today() && (!c.lastContact || last > c.lastContact)) { c.lastContact = last; Store.upsert('customers', c); }
      }
    });
    return added;
  }
  function syncCustomerFromCall(call) {
    const c = Store.get('customers', call.customerId);
    if (!c) return;
    c.lastContact = call.date;
    if (call.outcome === 'callback' && call.callbackDate) c.nextFollowUp = call.callbackDate;
    if (call.outcome === 'booked' && c.status === 'new') c.status = 'trial-booked';
    if (call.outcome === 'opt-out') { c.status = 'opted-out'; c.consentCalls = false; c.consentMarketing = false; }
    else if (c.status === 'new') c.status = 'contacted';
    Store.upsert('customers', c);
  }

  function labelOf(col, r) {
    if (col === 'customers') return `${r.firstName || ''} ${r.lastName || ''}`.trim() || r.email || r.id;
    return r.name || r.id;
  }
  const nameOf = (col, id) => { const r = id && Store.get(col, id); return r ? labelOf(col, r) : '—'; };

  const pillClass = (v) => ({
    active: 'ok', booked: 'ok', live: 'ok', open: 'ok', done: '', posted: 'ok',
    draft: 'warn', scheduled: 'info', dropped: 'bad',
    success: 'ok', loss: 'bad', 'in contact': 'info',
    'at-risk': 'warn', callback: 'warn', paused: 'warn', full: 'warn', planned: 'info', 'trial-booked': 'info',
    lapsed: 'bad', 'opted-out': 'bad', 'opt-out': 'bad', 'not-interested': 'bad', cancelled: 'bad',
  }[v] || '');
  const pill = (v) => v ? `<span class="pill ${pillClass(v)}">${esc(v)}</span>` : '—';

  // ---------- Table helper ----------
  // opts.sort = { k, dir } makes headers with a k clickable (▲/▼); opts.filterRow = <th>… html for a second header row.
  // opts.footer = html for a summary row under the table (e.g. row totals).
  function table(cols, rows, onRow, emptyMsg, opts = {}) {
    const th = (c) => opts.sort && c.k
      ? `<th class="sortable ${opts.sort.k === c.k ? 'sorted' : ''}" data-sort="${c.k}" title="정렬">${esc(c.h)} <span class="arrow">${opts.sort.k === c.k ? (opts.sort.dir > 0 ? '▲' : '▼') : '↕'}</span></th>`
      : `<th>${esc(c.h)}</th>`;
    const thead = `<thead><tr>${cols.map(th).join('')}</tr>${opts.filterRow ? `<tr class="filters">${opts.filterRow}</tr>` : ''}</thead>`;
    rowHandlers.push(onRow);
    const rh = rowHandlers.length - 1; // render() wires rows by this index — other tables on the page (e.g. 전환 리포트) have none
    if (!rows.length) {
      if (!opts.filterRow) { rowHandlers.pop(); return `<div class="table-wrap"><div class="empty">${esc(emptyMsg || 'Nothing here yet.')}</div></div>`; }
      return `<div class="table-wrap" data-tbl="${opts.tbl || ''}"><table>${thead}</table><div class="empty">${esc(emptyMsg || 'Nothing here yet.')}</div></div>`;
    }
    return `<div class="table-wrap" data-tbl="${opts.tbl || ''}"><table data-rh="${rh}">${thead}
      <tbody>${rows.map((r) => `<tr data-id="${esc(r.id)}">${cols.map((c) => `<td class="${c.log ? 'logcell' : c.wrap ? 'wrap' : ''}">${c.f(r)}</td>`).join('')}</tr>`).join('')}</tbody>${opts.footer ? `<tfoot><tr><td colspan="${cols.length}">${opts.footer}</td></tr></tfoot>` : ''}</table></div>`;
  }
  let rowHandlers = [];

  function head(title, extra = '') {
    return `<div class="view-head"><h1>${esc(title)}</h1>${extra}</div>`;
  }

  // ---------- Member trend (Dashboard) ----------
  // Monthly series built from the sheet's own dates: a member counts as active in a month
  // when 등록일자 <= that month's end and 유효기간 [종료일자] >= its start (no 유효기간 = still
  // running). Renewals are collapsed into one record (earliest 등록일자, latest 유효기간), so
  // this is the trend of member records, not of every registration — and members deleted
  // from the sheet are gone from it, so months far back read low. Both caveats sit in the
  // note under the charts.
  const CHART_ACTIVE = '#2d53a3', CHART_NEW = '#b27a1e'; // Oxford blue, brass — validated on the ivory panel (dataviz six checks)
  // Money on charts: axes and end labels short (350만, 1.2억), tooltips and tables in full won.
  const wonFull = (v) => `${Math.round(v).toLocaleString('ko-KR')}원`;
  const wonShort = (v) => (Math.abs(v) >= 1e8 ? `${+(v / 1e8).toFixed(1)}억` : Math.abs(v) >= 1e4 ? `${Math.round(v / 1e4).toLocaleString('ko-KR')}만` : String(Math.round(v)));
  // opts.money on a chart: short won on the axis, full won in the tooltip (figure data-fmt="won").
  const figAttr = (opts) => (opts && opts.money ? ' data-fmt="won"' : '');
  const axisOf = (opts) => (opts && opts.money ? wonShort : (v) => Math.round(v));
  const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  // Ticks every `step` months; the year rides the first one and every change of year.
  function monthTicks(points, step) {
    const out = [];
    let year = '';
    points.forEach((p, i) => {
      const last = i === points.length - 1;
      if (!(i % step === 0 || last)) return;
      if (last && out.length && i - out[out.length - 1].i < step / 2) out.pop(); // no collision at the right edge
      const y = p.m.slice(0, 4), m = p.m.slice(5);
      out.push({ i, text: y === year ? `${+m}월` : `${y}.${m}` });
      year = y;
    });
    return out;
  }
  function niceMax(v) {
    if (!(v > 0)) return 1;
    if (v <= 10) return Math.ceil(v / 2) * 2; // even, so the middle gridline is a whole number
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    for (const s of [1, 1.5, 2, 2.5, 3, 4, 5, 7.5]) if (v <= s * mag) return s * mag;
    return 10 * mag;
  }
  function memberTrend(members, months) {
    const rows = members.filter((c) => c.joined);
    const now = today().slice(0, 7);
    const earliest = rows.map((c) => c.joined.slice(0, 7)).sort()[0] || now;
    let first = months === 'all' ? earliest : ymAdd(now, -(months - 1));
    if (first < earliest) first = earliest;
    if (first > now) first = now;
    const out = [];
    for (let m = first; m <= now && out.length < 240; m = ymAdd(m, 1)) {
      const start = m + '-01', end = m + '-31';
      out.push({
        m,
        active: rows.filter((c) => c.joined <= end && (!c.validUntil || c.validUntil >= start)).length,
        added: rows.filter((c) => c.joined.slice(0, 7) === m).length,
      });
    }
    return { points: out, dated: rows.length, undated: members.length - rows.length };
  }

  // The coaches' yearly books (Months.gs → ?action=member-history): the counted roster of
  // every monthly payroll tab, current coaches and past ones. When the script has it, the
  // chart uses it instead of the reconstruction above, which only sees the synced roster.
  // Counts only, no names — kept in localStorage so the chart draws before the fetch returns,
  // then re-fetched once per page load (it only reads the cached tab, so it is quick): a copy
  // kept for hours hid a script update for just as long.
  const HISTORY_KEY = 'wellperion-squash.member-history';
  // Views drawn from the books: they re-render as the history loads or rebuilds.
  const historyView = () => state.view === 'dashboard' || state.view === 'revenue' || state.view === 'customers'; // customers: the 월 선택 list
  let historyCache = null, historyLoading = false, historyError = '', historyTried = false, historyProgress = '';
  let historyDone = 0, historyTotal = 0; // progress of 장부 새로고침, in month tabs
  let historyChecks = null; // this month's tabs as the script read them on the last 장부 새로고침
  try { historyCache = JSON.parse(localStorage.getItem(HISTORY_KEY) || 'null'); } catch (e) { historyCache = null; }
  if (historyCache && !Array.isArray(historyCache.totals)) historyCache = null; // saved before dropout existed
  async function loadMemberHistory(force) {
    if (historyLoading || !scriptSource() || (!force && historyTried)) return; // once per page load unless asked: a failed fetch must not loop through render()
    historyLoading = true; historyTried = true;
    try {
      const j = await socialCall('member-history');
      historyCache = { at: new Date().toISOString(), months: j.months || [], coachMonths: j.coachMonths || [], totals: j.totals || [], stale: j.stale || 0, untyped: j.untyped || 0, current: j.current || '' };
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(historyCache)); } catch (e) { /* ignore */ }
      historyError = '';
    } catch (err) {
      historyError = err.message || String(err);
    } finally {
      historyLoading = false;
      if (historyView()) render();
    }
  }
  // Dropout split (명단구분 in Months.gs). Colours: Oxford blue / brass / green as the coach
  // lines, which never share a chart with this one; 그 외 and "구분 없음" stay grey.
  const CHURN_CLASSES = [
    { k: 'M', label: '정회원', color: '#2d53a3' },
    { k: 'N', label: '비회원', color: '#b27a1e' },
    { k: 'J', label: '주니어', color: '#2e9e7c' },
    { k: 'O', label: '그 외', color: '#a39e93' },
  ];
  // 회원구분 → 주니어 / 성인. WSC is the sheets' junior class (same words as Sheets' junior segment).
  const isJuniorType = (t) => /wsc|주니어|학생|아동|kid/i.test(t);
  // A coach's rows (or everyone's with coach = ''), summed per month:
  // active = on that month's roster, added = 등록일자 in that month, junior/adult split by 회원구분.
  // left = on last month's roster, not on this one (the script works it out from hashed
  // roster keys); rate = left ÷ last month's roster. With no coach, active is the number of
  // distinct people across every coach's book, not the sum of the rosters.
  function historySeries(rows, coach) {
    const byMonth = {};
    rows.filter((r) => !coach || r.coach === coach).forEach((r) => {
      const p = byMonth[r.month] || (byMonth[r.month] = { m: r.month, active: 0, added: 0, junior: 0, adult: 0, newJoin: 0, renew: 0, split: true, left: null });
      p.active += r.members; p.added += r.joined;
      if (r.newJoin == null) p.split = false; else { p.newJoin += r.newJoin; p.renew += r.renew; }
      Object.entries(r.byType || {}).forEach(([t, n]) => { if (isJuniorType(t)) p.junior += n; else p.adult += n; });
    });
    const drops = coach
      ? ((historyCache && historyCache.coachMonths) || []).filter((d) => d.coach === coach)
      : ((historyCache && historyCache.totals) || []);
    drops.forEach((d) => {
      const p = byMonth[d.month];
      if (!p) return;
      p.left = d.left;
      p.leftBy = d.leftBy || null; p.baseBy = d.baseBy || null; // by 회원구분: J 주니어 · N 비회원 · M 정회원 · O 그 외
      if (!coach && d.people) p.active = d.people;
    });
    const out = Object.keys(byMonth).sort().map((m) => byMonth[m]);
    out.forEach((p, i) => {
      p.other = p.split ? Math.max(0, p.added - p.newJoin - p.renew) : 0;
      const prev = out[i - 1];
      p.rate = p.left != null && prev && prev.m === ymAdd(p.m, -1) && prev.active ? p.left / prev.active : null;
      // Dropout per 회원구분, rate over last month's roster of that class.
      for (const c of CHURN_CLASSES) {
        p['left' + c.k] = p.leftBy ? p.leftBy[c.k] || 0 : null;
        p['rate' + c.k] = p.leftBy && p.baseBy && p.baseBy[c.k] ? (p.leftBy[c.k] || 0) / p.baseBy[c.k] : null;
      }
      p.leftU = p.left != null && !p.leftBy ? p.left : 0; // counted before 명단구분 existed: no split
    });
    return out;
  }
  const pct = (r) => (r == null ? '—' : `${(100 * r).toFixed(1)}%`);
  // Months counted before the 신규/재등록/명단키 columns existed have no split and no dropout.
  // "장부 다시 읽기" has the script recount them: each call is time-budgeted (~4.5 min), so
  // keep calling while it reports months remaining.
  async function rebuildMemberHistory() {
    if (historyLoading) return;
    historyLoading = true; historyError = ''; historyProgress = '장부 읽는 중…'; historyDone = 0; historyTotal = 0;
    render();
    try {
      // ~90 month tabs across nine books take several rounds. The script saves every tab as
      // it goes, so a round that dies at the time limit loses nothing: just ask again.
      let failures = 0;
      for (let round = 1; round <= 30; round++) {
        let j;
        // ~75 s per round, so the bar moves; this month is recounted in the first round only.
        try { j = await socialCall('member-history', Object.assign({ rebuild: '1', budget: '75' }, round > 1 ? { skipCurrent: '1' } : {})); failures = 0; }
        catch (err) {
          if (++failures >= 3) throw err;
          historyProgress = `시간 초과 — 이어서 읽는 중 (${failures}/3)`;
          if (historyView()) render();
          continue;
        }
        historyCache = { at: new Date().toISOString(), months: j.months || [], coachMonths: j.coachMonths || [], totals: j.totals || [], stale: j.stale || 0, untyped: j.untyped || 0, current: j.current || '' };
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(historyCache)); } catch (e) { /* ignore */ }
        if (j.rebuilt && j.rebuilt.checks && j.rebuilt.checks.length) historyChecks = { at: new Date().toISOString(), rows: j.rebuilt.checks };
        const left = j.rebuilt ? j.rebuilt.remaining : 0;
        if (j.rebuilt && j.rebuilt.total) { historyTotal = j.rebuilt.total; historyDone = j.rebuilt.total - left; }
        if (!left) break;
        historyProgress = `${historyDone} / ${historyTotal}개월 · ${left}개월 남음`;
        if (historyView()) render();
      }
    } catch (err) {
      historyError = err.message || String(err);
    } finally {
      historyLoading = false; historyProgress = ''; historyDone = historyTotal = 0;
      if (historyView()) render();
    }
  }
  // ---------- Members → 월 선택: one past month, as its payroll tabs had it ----------
  // The month list and each month's tabs (책ID + gid) come from the 회원 추이 cache
  // (Months.gs); the rows are read live from the coach books through the same token-
  // protected CSV path as Sync (column whitelist applies), one row per sheet row, read-only.
  // Kept in memory only for this page load: past tabs rarely change, and nothing is stored.
  const rosterCache = {}; // month → { loading, rows, errors }
  const rosterMonths = () => [...new Set(((historyCache && historyCache.months) || []).map((r) => r.month))].sort().reverse();
  async function loadRoster(month) {
    const src = scriptSource();
    const tabs = ((historyCache && historyCache.months) || []).filter((r) => r.month === month && r.bookId && r.gid);
    if (!src || !tabs.length || (rosterCache[month] && (rosterCache[month].loading || rosterCache[month].rows))) return;
    rosterCache[month] = { loading: true, rows: null, errors: [] };
    const rows = [], errors = [];
    await Promise.all(tabs.map(async (t) => {
      try {
        const u = new URL(src.url); u.search = ''; u.searchParams.set('book', t.bookId); u.searchParams.set('gid', t.gid);
        const { headers, records } = Sheets.toTable(await Sheets.fetchCSV(u.toString(), tokenFor(src.url, src.token)));
        const map = Sheets.guessMapping(headers);
        records.forEach((r, i) => {
          const c = Sheets.mapRecord(r, map);
          if (!c.firstName && !c.lastName) return;
          rows.push(Object.assign(c, { id: `${month}|${t.coach}|${i}`, coach: t.coach, rosterTab: t.tab }));
        });
      } catch (err) { errors.push(`${t.coach} ${t.tab}: ${err.message || err}`); }
    }));
    rosterCache[month] = { loading: false, rows, errors };
    if (state.view === 'revenue' || state.view === 'customers' && (state.rosterMonth === month || state.rosterMonth === ymAdd(month, 1))) render();
  }
  // ---------- 이탈 회원: who was on last month's books and is on none this month ----------
  // Same rule and key as dropout_ in Months.gs (club-wide, personKey_), so the list matches the
  // 이탈 count. Both months are read live from the books, as above; names stay in this page.
  const leaverKey = (c) => String(labelOf('customers', c) || '').replace(/[[(（【][^)]）】]*[)]）】]/g, '').replace(/[0-9]+/g, '').replace(/s+/g, '').trim();
  function leaversOf(month) {
    const prev = ymAdd(month, -1), now = rosterCache[month], before = rosterCache[prev];
    if (!rosterMonths().includes(prev)) return { prev, rows: null };
    if (!before) loadRoster(prev);
    if (!now || !now.rows || !before || !before.rows) return { prev, loading: true };
    const stay = new Set(now.rows.map(leaverKey));
    const seen = new Map();
    before.rows.forEach((c) => {
      const k = leaverKey(c);
      if (!k || stay.has(k)) return;
      const hit = seen.get(k);
      if (!hit) seen.set(k, Object.assign({}, c, { coaches: [c.coach] }));
      else if (!hit.coaches.includes(c.coach)) hit.coaches.push(c.coach);
    });
    return { prev, rows: [...seen.values()].sort((a, b) => String(a.coaches[0]).localeCompare(String(b.coaches[0])) || labelOf('customers', a).localeCompare(labelOf('customers', b), 'ko')), errors: before.errors };
  }
  function leaversHtml(month) {
    const L = leaversOf(month);
    if (L.rows === null) return '';
    const title = `<h2>이탈 회원 <span class="muted-note">${L.prev.replace('-', '년 ')}월 명부에 있었는데 ${month.replace('-', '년 ')}월 명부에는 없는 회원</span></h2>`;
    if (L.loading) return `<section class="leavers">${title}${progressHtml(null, `${L.prev} 명단 읽는 중…`, '명단 읽는 중')}</section>`;
    if (!L.rows.length) return `<section class="leavers">${title}<p class="empty">이탈 회원이 없습니다.</p></section>`;
    const td = (v) => `<td>${v ? esc(v) : '—'}</td>`;
    return `<section class="leavers">${title.replace('</span></h2>', ` · ${L.rows.length}명</span></h2>`)}
      ${L.errors && L.errors.length ? `<p class="chart-note" style="color:var(--bad)">${L.errors.map(esc).join('<br>')}</p>` : ''}
      <div class="table-wrap" style="margin-bottom:14px"><table><thead><tr><th>이름</th><th>담당강사</th><th>회원구분</th><th>연락처</th><th>등록일자</th><th>유효기간</th><th>잔여 세션</th></tr></thead><tbody>
      ${L.rows.map((c) => `<tr>${td(labelOf('customers', c))}${td(c.coaches.join(', '))}${td(c.segment)}${td(c.phone || c.guardianPhone)}${td(c.joined)}${td(c.validUntil)}${td(c.sessionsLeft)}</tr>`).join('')}
      </tbody></table></div></section>`;
  }
  const monthSelect = () => {
    const months = rosterMonths();
    return `<select id="roster-month" title="지난 달 명단과 요약을 봅니다 (코치 장부의 그 달 탭)"><option value="">이번 달 (Sync)</option>${months.map((m) => `<option value="${m}" ${state.rosterMonth === m ? 'selected' : ''}>${m.replace('-', '년 ')}월</option>`).join('')}${!months.length ? '<option disabled>장부 기록 불러오는 중…</option>' : ''}</select>`;
  };
  function rosterMonthView() {
    loadMemberHistory();
    const month = state.rosterMonth;
    const cached = rosterCache[month];
    const tabRows = ((historyCache && historyCache.months) || []).filter((r) => r.month === month);
    const located = tabRows.filter((r) => r.bookId && r.gid);
    if (!cached && located.length) loadRoster(month);
    // Summary from the cached counts: the same numbers as the Dashboard charts, for one month.
    const p = historyCache ? historySeries(historyCache.months, '').find((q) => q.m === month) : null;
    const revenue = tabRows.reduce((a, r) => a + (r.revenue || 0), 0);
    const hasRevenue = tabRows.some((r) => r.revenue != null);
    const card = (n, l) => `<div class="card"><div class="num">${n}</div><div class="label">${l}</div></div>`;
    const leftBy = p && p.leftBy ? CHURN_CLASSES.filter((c) => p.leftBy[c.k]).map((c) => `${c.label} ${p.leftBy[c.k]}`).join(' · ') : '';
    const summary = p ? `<div class="cards">
        ${card(p.active, '활동 회원')}
        ${card(p.split ? p.newJoin : p.added, p.split ? '신규' : '등록')}
        ${p.split ? card(p.renew, '재등록') : ''}
        ${card(p.left == null ? '—' : p.left, `이탈${p.rate != null ? ` · ${pct(p.rate)}` : ''}${leftBy ? `<br><span class="muted-note">${esc(leftBy)}</span>` : ''}`)}
        ${hasRevenue ? card(wonFull(revenue).replace('원', ''), '매출 (원)') : ''}
      </div>
      ${tabRows.length > 1 ? `<div class="table-wrap" style="margin-bottom:14px"><table><thead><tr><th>담당강사</th><th>탭</th><th>명부</th><th>신규</th><th>재등록</th>${hasRevenue ? '<th>매출</th>' : ''}</tr></thead><tbody>${tabRows.map((r) => `<tr><td>${esc(r.coach)}</td><td>${esc(r.tab)}</td><td>${r.members}</td><td>${r.newJoin == null ? '—' : r.newJoin}</td><td>${r.renew == null ? '—' : r.renew}</td>${hasRevenue ? `<td>${r.revenue == null ? '—' : wonFull(r.revenue)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : ''}` : '';
    let body;
    if (!historyCache) body = `<p class="empty">${historyError ? `장부 기록을 불러오지 못했습니다: ${esc(historyError)}` : '장부 기록 불러오는 중…'}</p>`;
    else if (!located.length) body = `<p class="empty">이 달의 명단 위치가 아직 저장되지 않았습니다. Dashboard → 회원 추이의 <strong>장부 다시 읽기</strong>를 한 번 실행하면 볼 수 있습니다.</p>`;
    else if (!cached || cached.loading) body = progressHtml(null, `${month} 명단 읽는 중… (장부를 여는 데 20–60초)`, '명단 읽는 중');
    else {
      const ts = tbl('roster');
      const visible = Store.settings().sheet.columns || DEFAULT_COLUMNS;
      const cols = CUSTOMER_COLUMNS.filter((c) => visible.includes(c.k));
      let rows = applyFilters(cached.rows, ts);
      rows = sortRows(rows, cols, ts);
      const shown = rows.slice(0, ts.limit);
      body = `${cached.errors.length ? `<p class="chart-note" style="color:var(--bad)">${cached.errors.map(esc).join('<br>')}</p>` : ''}
        <p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">${rows.length} / ${cached.rows.length}행 (${persons(rows)}명) — 그 달 장부 탭의 행 그대로 (재등록 행도 따로), 읽기 전용.</p>
        ${table(cols, shown, null, '조건에 맞는 회원이 없습니다.', { tbl: 'roster', sort: ts.sort, filterRow: filterRow(cols, cached.rows, ts), footer: pageFooter(ts, shown.length, rows.length, 'roster', '행') })}`;
    }
    const nf = activeFilters(tbl('roster'));
    const extra = `${monthSelect()}${nf ? `<button class="ghost" id="btn-clear-roster-filters">필터 해제 (${nf})</button>` : ''}${cached && cached.rows ? '<button class="ghost" id="btn-roster-csv">이 달 CSV</button>' : ''}`;
    return head(`Members · ${month.replace('-', '년 ')}월`, extra) + summary + (cached && cached.rows ? leaversHtml(month) : '') + body;
  }

  function historyTrend(months, coach) {
    const rows = (historyCache && historyCache.months) || [];
    if (!rows.length) return null;
    const now = today().slice(0, 7);
    const first = months === 'all' ? '' : ymAdd(now, -(months - 1));
    const inRange = (p) => p.m >= first && p.m <= now;
    const latest = rows.map((r) => r.month).filter((m) => m <= now).sort().pop() || now;
    // Coaches on the newest month's books first (largest roster first), then those who have left.
    const size = (c) => rows.filter((r) => r.coach === c && r.month === latest).reduce((a, r) => a + r.members, 0);
    const coaches = [...new Set(rows.map((r) => r.coach))];
    const current = coaches.filter((c) => size(c) > 0).sort((a, b) => size(b) - size(a) || a.localeCompare(b, 'ko'));
    const past = coaches.filter((c) => !current.includes(c)).sort((a, b) => a.localeCompare(b, 'ko'));
    return {
      points: historySeries(rows, coach).filter(inRange),
      perCoach: current.concat(past).map((c) => ({ coach: c, current: current.includes(c), points: historySeries(rows, c) })),
      inRange, latest,
      books: new Set(rows.map((r) => r.book)).size,
      coaches: current.concat(past), current,
      at: historyCache.at,
    };
  }

  // Coach lines: at most three, so every pair stays apart for colour-blind readers and each
  // line can carry its own end label (validated all-pairs on the ivory panel: Oxford blue / brass / green).
  const SERIES_COLORS = ['#2d53a3', '#b27a1e', '#2e9e7c'];
  function coachSeries(hist, key = 'active') {
    const solo = hist.perCoach.length <= SERIES_COLORS.length;
    const named = solo ? hist.perCoach : hist.perCoach.filter((c) => c.current).slice(0, SERIES_COLORS.length - 1);
    const rest = hist.perCoach.filter((c) => !named.includes(c));
    const months = [...new Set(hist.perCoach.flatMap((c) => c.points.map((p) => p.m)))].filter((m) => hist.inRange({ m })).sort();
    // A month with no book for the coach: 0 members, but for money a gap in the line — a coach
    // who left did not earn 0, they are just not in the books any more.
    const none = key === 'active' ? 0 : null;
    const at = (c, m) => { const p = c.points.find((q) => q.m === m); return p ? p[key] || 0 : none; };
    const series = named.map((c, i) => ({ key: 's' + i, label: c.coach, color: SERIES_COLORS[i] }));
    if (rest.length) series.push({ key: 's' + named.length, label: rest.every((c) => !c.current) ? '이전 코치' : '그 외 코치', color: SERIES_COLORS[named.length], members: rest.map((c) => c.coach) });
    const points = months.map((m) => {
      const p = { m };
      named.forEach((c, i) => { p['s' + i] = at(c, m); });
      if (rest.length) { const vs = rest.map((c) => at(c, m)).filter((v) => v != null); p['s' + named.length] = vs.length ? vs.reduce((a, v) => a + v, 0) : none; }
      return p;
    });
    return { series, points };
  }

  // Columns stacked by series (same geometry as barChart), 2px of surface between segments.
  // extra(p) adds tooltip rows that are not bars, e.g. the dropout rate.
  function stackedBarChart(points, series, label, extra, opts = {}) {
    const W = 1500, H = 190, L = 56, R = 34, T = 16, B = 34;
    const iw = W - L - R, ih = H - T - B, n = points.length;
    const total = (p) => series.reduce((a, s) => a + (p[s.key] || 0), 0);
    const max = niceMax(Math.max(...points.map(total), 1));
    const band = iw / n, bw = Math.min(24, Math.max(3, band - 2));
    const y = (v) => T + ih - (ih * v) / max;
    const step = Math.ceil(n / 12);
    const bars = (p, i) => {
      const bx = L + band * i + (band - bw) / 2;
      let base = 0;
      const segs = series.filter((s) => p[s.key] > 0);
      return segs.map((s, k) => {
        const v0 = base, v1 = base + p[s.key]; base = v1;
        const top = k === segs.length - 1;
        const y1 = y(v1) + (top ? 0 : 1), y0 = y(v0) - (k ? 1 : 0); // 1px off each shared edge = 2px gap
        if (y0 - y1 < 0.5) return '';
        const r = top ? Math.min(4, bw / 2, y0 - y1) : 0;
        return `<path d="M${bx.toFixed(1)},${(y1 + r).toFixed(1)} a${r},${r} 0 0 1 ${r},${-r} h${(bw - 2 * r).toFixed(1)} a${r},${r} 0 0 1 ${r},${r} V${y0.toFixed(1)} H${bx.toFixed(1)} Z" fill="${s.color}"/>`;
      }).join('');
    };
    const legend = series.length > 1 ? `<div class="chart-legend">${series.map((s) => `<span><i class="sq" style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
    const axis = axisOf(opts);
    return `${legend}<figure class="chart"${figAttr(opts)}>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
        ${[0, 1].map((f) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(max * f).toFixed(1)}" y2="${y(max * f).toFixed(1)}"/><text class="tick" x="${L - 8}" y="${(y(max * f) + 4).toFixed(1)}" text-anchor="end">${axis(max * f)}</text>`).join('')}
        ${points.map(bars).join('')}
        ${monthTicks(points, step).map((t) => `<text class="tick" x="${(L + band * t.i + band / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(t.text)}</text>`).join('')}
        ${points.map((p, i) => `<rect class="hit" tabindex="0" data-x="${(L + band * i + band / 2).toFixed(1)}" data-y="${y(total(p)).toFixed(1)}" data-label="${esc(p.m)}" data-rows="${esc(JSON.stringify(series.map((s) => [s.label, s.color, p[s.key] || 0]).concat(extra ? extra(p) : [])))}" x="${(L + band * i).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ih}" fill="transparent"/>`).join('')}
      </svg>
      <div class="chart-tip" hidden></div>
    </figure>`;
  }

  // Lines, several series on one axis (same geometry as lineChart). Identity is never colour
  // alone: a legend above, the value + name at each line's end, and every value in the tooltip.
  // opts.tick(p, i) labels the x axis (default: months); opts.fmt(v) formats values. A null
  // value is a gap: the line breaks there and its end label sits on its last real point.
  function multiLineChart(points, series, label, opts = {}) {
    const W = 1500, H = 250, L = 56, R = 120, T = 16, B = 34; // R leaves room for the end labels
    const iw = W - L - R, ih = H - T - B, n = points.length;
    const fmt = opts.fmt || ((v) => String(v));
    const val = (p, s) => (p[s.key] == null ? null : p[s.key]);
    const max = niceMax(Math.max(...points.flatMap((p) => series.map((s) => val(p, s) || 0)), 1));
    const x = (i) => n === 1 ? L + iw / 2 : L + (iw * i) / (n - 1);
    const y = (v) => T + ih - (ih * v) / max;
    const band = n === 1 ? iw : iw / (n - 1);
    const step = Math.ceil(n / 12);
    const ticks = opts.tick ? points.map((p, i) => ({ i, text: opts.tick(p, i) })).filter((t) => t.i % step === 0 || t.i === n - 1) : monthTicks(points, step);
    const path = (s) => { let pen = false; return points.map((p, i) => { const v = val(p, s); if (v == null) { pen = false; return ''; } const c = `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; return c; }).join(' '); };
    // End labels: stacked by value, pushed apart so two close lines don't print over each other.
    const ends = series.map((s) => { let i = n - 1; while (i >= 0 && val(points[i], s) == null) i--; return i < 0 ? null : { s, i, v: val(points[i], s), y: y(val(points[i], s)) }; })
      .filter(Boolean).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if (i && e.y - ends[i - 1].ly < 16) e.ly = ends[i - 1].ly + 16; else e.ly = e.y; });
    const tickText = opts.money ? wonShort : (v) => (Number.isInteger(v) ? v : +v.toFixed(1));
    const legend = `<div class="chart-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}${s.members ? ` <em>(${s.members.map(esc).join(', ')})</em>` : ''}</span>`).join('')}</div>`;
    return `${legend}<figure class="chart"${figAttr(opts)}>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
        ${[0, 0.5, 1].map((f) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(max * f).toFixed(1)}" y2="${y(max * f).toFixed(1)}"/><text class="tick" x="${L - 8}" y="${(y(max * f) + 4).toFixed(1)}" text-anchor="end">${tickText(max * f)}</text>`).join('')}
        ${series.map((s) => `<path d="${path(s)}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
        ${ticks.map((t) => `<text class="tick" x="${x(t.i).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(t.text)}</text>`).join('')}
        <line class="crosshair" x1="0" x2="0" y1="${T}" y2="${T + ih}" style="display:none"/>
        ${ends.map((e) => `<circle cx="${x(e.i).toFixed(1)}" cy="${e.y.toFixed(1)}" r="4.5" fill="${e.s.color}" stroke="#fff" stroke-width="2"/><text class="end-label" x="${(x(e.i) + 12).toFixed(1)}" y="${(e.ly + 4).toFixed(1)}">${esc((opts.money && !opts.fmt ? wonShort : fmt)(e.v))} <tspan class="tick">${esc(e.s.label)}</tspan></text>`).join('')}
        ${points.map((p, i) => `<rect class="hit" tabindex="0" data-x="${x(i).toFixed(1)}" data-y="${T}" data-label="${esc(opts.tick ? opts.tick(p, i) : p.m)}" data-rows="${esc(JSON.stringify(series.map((s) => [s.label, s.color, val(p, s) == null ? '—' : opts.fmt ? fmt(val(p, s)) : val(p, s)])))}" x="${(x(i) - band / 2).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ih}" fill="transparent"/>`).join('')}
      </svg>
      <div class="chart-tip" hidden></div>
    </figure>`;
  }


  // One row per coach: where the roster stands and which way it is going.
  function coachTable(hist) {
    const now = hist.latest, prev = ymAdd(now, -1), yearAgo = ymAdd(now, -12);
    const at = (pts, m) => { const p = pts.find((q) => q.m === m); return p ? p.active : null; };
    const diff = (a, b) => (a == null || b == null ? '—' : `<span style="color:${a - b < 0 ? 'var(--bad)' : 'inherit'}">${a - b > 0 ? '+' : ''}${a - b}</span>`);
    const rows = hist.perCoach.map(({ coach, current, points }) => {
      const cur = at(points, now);
      const last12 = points.filter((p) => p.m > yearAgo && p.m <= now);
      const peak = last12.reduce((a, p) => (p.active > a.active ? p : a), { active: 0, m: '' });
      const juniors = points.find((p) => p.m === now);
      const rated = last12.filter((p) => p.rate != null);
      const leftSum = rated.reduce((a, p) => a + p.left, 0);
      const avgRate = rated.length ? rated.reduce((a, p) => a + p.rate, 0) / rated.length : null;
      const split = last12.length && last12.every((p) => p.split);
      return `<tr${current ? '' : ' style="color:var(--muted)"'}><td>${esc(coach)}${current ? '' : ' <span class="muted-note">(이전)</span>'}</td>
        <td>${cur == null ? '—' : cur}</td><td>${diff(cur, at(points, prev))}</td><td>${diff(cur, at(points, yearAgo))}</td>
        <td>${juniors && juniors.active ? `${Math.round((100 * juniors.junior) / juniors.active)}%` : '—'}</td>
        <td>${last12.reduce((a, p) => a + p.added, 0)}${split ? ` <span class="muted-note">(신규 ${last12.reduce((a, p) => a + p.newJoin, 0)} · 재등록 ${last12.reduce((a, p) => a + p.renew, 0)})</span>` : ''}</td>
        <td>${rated.length ? `${leftSum} <span class="muted-note">(월 ${pct(avgRate)})</span>` : '—'}</td><td>${peak.m ? `${peak.active} <span class="muted-note">(${esc(peak.m)})</span>` : '—'}</td></tr>`;
    });
    return `<h3 class="chart-title">코치별 현황 <span>${esc(now)} 장부 기준</span></h3>
      <div class="table-wrap"><table><thead><tr><th>담당강사</th><th>회원</th><th>전월 대비</th><th>전년 동월 대비</th><th>주니어 비율</th><th>최근 12개월 등록</th><th>12개월 이탈 (월평균)</th><th>12개월 최고</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>`;
  }

  // Line + area, one series: the level — how many members there are.
  function lineChart(points, key, color, label, opts = {}) {
    const W = 1500, H = 250, L = 56, R = 34, T = 16, B = 34; // wide viewBox: the SVG scales to the panel width, so a tall box would render huge
    const iw = W - L - R, ih = H - T - B, n = points.length;
    const max = niceMax(Math.max(...points.map((p) => p[key]), 1));
    const x = (i) => n === 1 ? L + iw / 2 : L + (iw * i) / (n - 1);
    const y = (v) => T + ih - (ih * v) / max;
    const band = n === 1 ? iw : iw / (n - 1);
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
    const area = `${line} L${x(n - 1).toFixed(1)},${(T + ih).toFixed(1)} L${x(0).toFixed(1)},${(T + ih).toFixed(1)} Z`;
    const step = Math.ceil(n / 12);
    const last = points[n - 1];
    const axis = axisOf(opts);
    return `<figure class="chart"${figAttr(opts)}>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
        ${[0, 0.5, 1].map((f) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(max * f).toFixed(1)}" y2="${y(max * f).toFixed(1)}"/><text class="tick" x="${L - 8}" y="${(y(max * f) + 4).toFixed(1)}" text-anchor="end">${axis(max * f)}</text>`).join('')}
        <path d="${area}" fill="${color}" fill-opacity=".1"/>
        <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${monthTicks(points, step).map((t) => `<text class="tick" x="${x(t.i).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(t.text)}</text>`).join('')}
        <line class="crosshair" x1="0" x2="0" y1="${T}" y2="${T + ih}" style="display:none"/>
        <circle class="focus-dot" r="4.5" fill="${color}" stroke="#fff" stroke-width="2" style="display:none"/>
        <circle cx="${x(n - 1).toFixed(1)}" cy="${y(last[key]).toFixed(1)}" r="4.5" fill="${color}" stroke="#fff" stroke-width="2"/>
        <text class="end-label" x="${(x(n - 1) - 8).toFixed(1)}" y="${(y(last[key]) - 12 < T + 10 ? y(last[key]) + 20 : y(last[key]) - 12).toFixed(1)}" text-anchor="end">${opts.money ? wonShort(last[key]) : last[key]}</text>
        ${points.map((p, i) => `<rect class="hit" tabindex="0" data-x="${x(i).toFixed(1)}" data-y="${y(p[key]).toFixed(1)}" data-label="${esc(p.m)}" data-v="${p[key]}" x="${(x(i) - band / 2).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ih}" fill="transparent"/>`).join('')}
      </svg>
      <div class="chart-tip" hidden></div>
    </figure>`;
  }

  // Columns, one series: the flow — how many joined that month.
  function barChart(points, key, color, label, opts = {}) {
    const W = 1500, H = 190, L = 56, R = 34, T = 16, B = 34;
    const iw = W - L - R, ih = H - T - B, n = points.length;
    const max = niceMax(Math.max(...points.map((p) => p[key]), 1));
    const band = iw / n, bw = Math.min(24, Math.max(3, band - 2)); // <=24px thick, 2px of surface between neighbours
    const y = (v) => T + ih - (ih * v) / max;
    const step = Math.ceil(n / 12);
    const bar = (p, i) => {
      const h = (ih * p[key]) / max, bx = L + band * i + (band - bw) / 2, by = T + ih - h;
      if (!h) return '';
      const r = Math.min(4, bw / 2, h);
      return `<path d="M${bx.toFixed(1)},${(by + r).toFixed(1)} a${r},${r} 0 0 1 ${r},${-r} h${(bw - 2 * r).toFixed(1)} a${r},${r} 0 0 1 ${r},${r} V${(T + ih).toFixed(1)} H${bx.toFixed(1)} Z" fill="${color}"/>`;
    };
    const axis = axisOf(opts);
    return `<figure class="chart"${figAttr(opts)}>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
        ${[0, 1].map((f) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(max * f).toFixed(1)}" y2="${y(max * f).toFixed(1)}"/><text class="tick" x="${L - 8}" y="${(y(max * f) + 4).toFixed(1)}" text-anchor="end">${axis(max * f)}</text>`).join('')}
        ${points.map(bar).join('')}
        ${monthTicks(points, step).map((t) => `<text class="tick" x="${(L + band * t.i + band / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(t.text)}</text>`).join('')}
        ${points.map((p, i) => `<rect class="hit" tabindex="0" data-x="${(L + band * i + band / 2).toFixed(1)}" data-y="${y(p[key]).toFixed(1)}" data-label="${esc(p.m)}" data-v="${p[key]}" x="${(L + band * i).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ih}" fill="transparent"/>`).join('')}
      </svg>
      <div class="chart-tip" hidden></div>
    </figure>`;
  }

  // Hover/focus layer: the hit rects carry the values, so the tooltip needs no lookup table.
  // Labels go in with textContent — they come from the sheet.
  function wireChart(fig) {
    const svg = fig.querySelector('svg'), tip = fig.querySelector('.chart-tip');
    const cross = fig.querySelector('.crosshair'), dot = fig.querySelector('.focus-dot');
    const unit = (v) => (fig.dataset.fmt === 'won' ? wonFull(v) : `${v}명`);
    const hide = () => { tip.hidden = true; if (cross) cross.style.display = 'none'; if (dot) dot.style.display = 'none'; };
    const show = (r) => {
      const vb = svg.viewBox.baseVal, box = svg.getBoundingClientRect();
      const cx = +r.dataset.x, cy = +r.dataset.y, sx = box.width / vb.width, sy = box.height / vb.height;
      if (cross) { cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.style.display = ''; }
      if (dot) { dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.style.display = ''; }
      tip.textContent = '';
      tip.classList.toggle('multi', !!r.dataset.rows);
      if (r.dataset.rows) { // several series: the month, then one "● name value" line each
        const l = document.createElement('span'); l.textContent = r.dataset.label;
        tip.append(l);
        JSON.parse(r.dataset.rows).forEach(([name, color, val]) => {
          const row = document.createElement('div');
          const key = document.createElement('i'); if (color) key.style.background = color; else key.style.visibility = 'hidden';
          const nm = document.createElement('span'); nm.textContent = name;
          const v = document.createElement('strong'); v.textContent = typeof val === 'number' ? unit(val) : val;
          row.append(key, nm, v);
          tip.append(row);
        });
      } else {
        const v = document.createElement('strong'); v.textContent = unit(+r.dataset.v);
        const l = document.createElement('span'); l.textContent = r.dataset.label;
        tip.append(v, l);
      }
      tip.hidden = false;
      tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, cx * sx - tip.offsetWidth / 2))}px`;
      tip.style.top = `${Math.max(0, cy * sy - tip.offsetHeight - 10)}px`;
    };
    fig.querySelectorAll('rect.hit').forEach((r) => { r.onpointerenter = () => show(r); r.onfocus = () => show(r); r.onblur = hide; });
    fig.onpointerleave = hide;
  }

  // What the script understood in each coach's current month tab: which columns it found,
  // the 등록분류 words, and dates it could not read (digits shown as 9). Opens by itself when
  // something looks off — registrations dated this month but none classed 신규/재등록,
  // unreadable dates, or a missing column.
  // 장부 새로고침 progress: determinate once the first round reports how many month tabs
  // there are, a sliding bar before that.
  function progressBar() {
    return progressHtml(historyTotal ? historyDone / historyTotal : null, historyProgress || '장부 읽는 중…', '장부 읽는 중');
  }
  // frac = 0…1, or null for a sliding bar while the total is not known yet.
  function progressHtml(frac, text, label, id) {
    const pct = frac == null ? null : Math.round(100 * frac);
    return `<div class="progress-wrap"${id ? ` id="${id}"` : ''} role="progressbar" aria-label="${esc(label)}" ${pct == null ? '' : `aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"`}>
      <div class="progress${pct == null ? ' indeterminate' : ''}"><i style="width:${pct == null ? 30 : Math.max(2, pct)}%"></i></div>
      <span>${esc(text)}${pct == null ? '' : ` · ${pct}%`}</span>
    </div>`;
  }

  function historyCheckTable() {
    if (!historyChecks) return '';
    const off = (r) => r.error || !r.check || !r.check.columns || r.check.columns.iReg == null || r.check.columns.iJoined == null
      || r.check.unreadDates > 0 || (r.joined > 0 && r.newJoin + r.renew === 0);
    const cols = (c) => c ? ['iJoined', 'iReg', 'iType', 'iPay'].map((k) => `${{ iJoined: '등록일자', iReg: '등록분류', iType: '회원구분', iPay: '결제 금액' }[k]}: ${c[k] ? esc(c[k]) : '<b style="color:var(--bad)">없음</b>'}`).join(' · ') : '—';
    const regs = (v) => Object.entries(v || {}).map(([k, n]) => `${esc(k)} ${n}`).join(', ') || '—';
    const rows = historyChecks.rows.map((r) => r.error
      ? `<tr><td>${esc(r.coach)}</td><td>${esc(r.tab)}</td><td colspan="6" style="color:var(--bad)">${esc(r.error)}</td></tr>`
      : `<tr><td>${esc(r.coach)}</td><td>${esc(r.tab)}</td><td>${r.members}</td><td>${r.joined} <span class="muted-note">(신규 ${r.newJoin} · 재등록 ${r.renew})</span></td><td>${r.personal == null ? '<b style="color:var(--bad)">개인매출 칸 없음</b>' : wonFull(r.personal)}</td>
          <td class="wrap">${regs(r.check && r.check.regValues)}</td>
          <td>${r.check && r.check.unreadDates ? `<span style="color:var(--bad)">${r.check.unreadDates}건</span> <span class="muted-note">${r.check.unreadSamples.map(esc).join(', ')}</span>` : '0'}</td>
          <td class="wrap">${cols(r.check && r.check.columns)}</td></tr>`);
    return `<details class="chart-table"${historyChecks.rows.some(off) ? ' open' : ''}><summary>이번 달 장부 점검 · ${new Date(historyChecks.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</summary>
      <div class="table-wrap"><table><thead><tr><th>담당강사</th><th>탭</th><th>명부</th><th>이번 달 등록일자</th><th>개인매출</th><th>등록분류 값</th><th>못 읽은 날짜</th><th>찾은 열</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>
      <p class="chart-note">신규·재등록은 등록일자가 이번 달이고 등록분류에 "신규" 또는 "재등록"이 들어간 행만 셉니다. 이름은 표시하지 않습니다.</p>
    </details>`;
  }

  function trendPanel(members) {
    loadMemberHistory();
    const hist = historyTrend(state.trendMonths, state.trendCoach);
    const books = !!(hist && hist.perCoach.length);
    const coach = books && hist.coaches.includes(state.trendCoach) ? state.trendCoach : '';
    const { points, dated, undated } = books ? hist : memberTrend(members, state.trendMonths);
    if (!points.length && !books) return '';
    const n = points.length, last = points[n - 1] || { active: 0 }, prev = points[n - 2];
    const delta = prev ? last.active - prev.active : 0;
    const rangeBtn = (v, l) => `<button class="chip ${state.trendMonths === v ? 'on' : ''}" data-trend="${v}">${l}</button>`;
    const coachBtn = (v, l) => `<button class="chip ${coach === v ? 'on' : ''}" data-trend-coach="${esc(v)}">${esc(l)}</button>`;
    const sum = points.reduce((a, p) => a + p.added, 0);
    const split = books && points.some((p) => p.junior || p.adult);
    const byCoach = books && !coach && hist.perCoach.length > 1 ? coachSeries(hist) : null;
    const who = coach ? `${esc(coach)} · ` : '';
    const splitJoins = books && points.length && points.every((p) => p.split);
    const hasOther = splitJoins && points.some((p) => p.other > 0);
    const churn = books && points.some((p) => p.left != null);
    const lastRated = churn ? points.filter((p) => p.left != null).pop() : null;
    const stale = books && historyCache.stale ? historyCache.stale : 0;
    // 이탈 by 회원구분: chips appear once at least one month carries the split.
    const typedChurn = churn && points.some((p) => p.leftBy);
    const shownClasses = typedChurn ? CHURN_CLASSES.filter((c) => c.k !== 'O' || points.some((p) => p.leftO || (p.baseBy && p.baseBy.O))) : [];
    const churnCls = typedChurn ? shownClasses.find((c) => c.k === state.churnClass) || null : null;
    const churnBtn = (v, l) => `<button class="chip ${(churnCls ? churnCls.k : '') === v ? 'on' : ''}" data-churn-class="${v}">${esc(l)}</button>`;
    const untyped = books && historyCache.untyped && !stale ? historyCache.untyped : 0;
    const CHURN = '#9a4a6e'; // mulberry: its own identity, not the burgundy alert colour and not a coach/sign-up hue
    return `<div class="panel chart-panel">
      <div class="chart-head">
        <h2>회원 추이 <span class="muted-note">${who}활동 회원 ${last.active}명${prev ? ` · 전월 대비 ${delta > 0 ? '+' : ''}${delta}명` : ''}${lastRated ? ` · ${esc(lastRated.m)} 이탈 ${lastRated.left}명 (${pct(lastRated.rate)})` : ''}</span></h2>
        <div class="chips">${rangeBtn(12, '12개월')}${rangeBtn(24, '24개월')}${rangeBtn('all', '전체')}${scriptSource() ? `<button class="chip" id="btn-history" ${historyLoading ? 'disabled' : ''}>${historyLoading ? '읽는 중…' : '장부 새로고침'}</button>` : ''}</div>
      </div>
      ${historyLoading ? progressBar() : ''}
      ${stale && scriptSource() ? `<p class="chart-note">${stale}개월은 신규·재등록과 이탈 집계 전에 저장된 기록입니다. <button class="chip" id="btn-history-rebuild" ${historyLoading ? 'disabled' : ''}>장부 다시 읽기</button> <span class="muted-note">(몇 분 걸릴 수 있습니다)</span></p>` : ''}
      ${books ? `<div class="chips coach-chips"><span class="muted-note">담당강사</span>${coachBtn('', '전체')}${hist.current.map((c) => coachBtn(c, c)).join('')}${hist.coaches.filter((c) => !hist.current.includes(c)).map((c) => coachBtn(c, c + ' (이전)')).join('')}</div>` : ''}
      ${points.length ? `
      <h3 class="chart-title">${who}활동 회원 수 <span>${books ? '그 달 장부 명부에 있는 회원' : '월말 기준 · 유효기간이 남아 있는 회원'}</span></h3>
      ${lineChart(points, 'active', CHART_ACTIVE, '월별 활동 회원 수')}
      ${splitJoins
        ? `<h3 class="chart-title">${who}등록 <span>등록일자가 그 달인 회원 · 신규 ${points.reduce((a, p) => a + p.newJoin, 0)} · 재등록 ${points.reduce((a, p) => a + p.renew, 0)}${hasOther ? ` · 기타 ${points.reduce((a, p) => a + p.other, 0)}` : ''}명</span></h3>
      ${stackedBarChart(points, [{ key: 'newJoin', label: '신규', color: SERIES_COLORS[0] }, { key: 'renew', label: '재등록', color: SERIES_COLORS[1] }].concat(hasOther ? [{ key: 'other', label: '기타 (등록분류 없음)', color: '#a39e93' }] : []), '월별 신규·재등록 수')}`
        : `<h3 class="chart-title">${who}신규 등록 <span>등록일자가 그 달인 회원${books ? ' (재등록 포함)' : ''} · 기간 합계 ${sum}명</span></h3>
      ${barChart(points, 'added', CHART_NEW, '월별 신규 등록 수')}`}
      ${churn ? `<h3 class="chart-title">${who}이탈${churnCls ? ` · ${esc(churnCls.label)}` : ''} <span>지난달 명부에 있었는데 이번 달 명부에 없는 회원 · 이탈률 = 이탈 ÷ 지난달 ${churnCls ? esc(churnCls.label) : '회원'}</span></h3>
      ${typedChurn ? `<div class="chips coach-chips"><span class="muted-note">회원구분</span>${churnBtn('', '전체')}${shownClasses.map((c) => churnBtn(c.k, c.label)).join('')}</div>` : ''}
      ${churnCls
        ? stackedBarChart(points.map((p) => Object.assign({}, p, { ['left' + churnCls.k]: p['left' + churnCls.k] || 0 })), [{ key: 'left' + churnCls.k, label: churnCls.label + ' 이탈', color: churnCls.color }], `월별 ${churnCls.label} 이탈 회원 수`, (p) => [['이탈률', null, points.find((q) => q.m === p.m)['left' + churnCls.k] == null ? '구분 기록 없음' : pct(p['rate' + churnCls.k])]])
        : typedChurn
          ? stackedBarChart(points, shownClasses.map((c) => ({ key: 'left' + c.k, label: c.label, color: c.color })).concat(points.some((p) => p.leftU) ? [{ key: 'leftU', label: '구분 없음 (다시 읽기 전)', color: '#d6d1c4' }] : []), '월별 회원구분별 이탈 회원 수', (p) => [['이탈률', null, points.find((q) => q.m === p.m).left == null ? '기록 없음' : pct(p.rate)]])
          : stackedBarChart(points.map((p) => Object.assign({}, p, { left: p.left || 0 })), [{ key: 'left', label: '이탈', color: CHURN }], '월별 이탈 회원 수', (p) => [['이탈률', null, points.find((q) => q.m === p.m).left == null ? '기록 없음' : pct(p.rate)]])}
      ${untyped && scriptSource() ? `<p class="chart-note">${untyped}개월은 이전 형식으로 저장된 기록입니다 (회원구분별 이탈과 Members의 월별 명단이 없음). <button class="chip" id="btn-history-rebuild" ${historyLoading ? 'disabled' : ''}>장부 다시 읽기</button> <span class="muted-note">(몇 분 걸릴 수 있습니다)</span></p>` : ''}` : ''}
      ${split ? `<h3 class="chart-title">${who}주니어 · 성인 <span>회원구분 WSC = 주니어, 나머지 = 성인</span></h3>
      ${multiLineChart(points, [{ key: 'junior', label: '주니어', color: SERIES_COLORS[0] }, { key: 'adult', label: '성인', color: SERIES_COLORS[1] }], '월별 주니어·성인 회원 수')}` : ''}`
      : `<p class="empty">${esc(coach)} 코치의 장부에 이 기간 기록이 없습니다. 기간을 '전체'로 바꿔 보세요.</p>`}
      ${byCoach && byCoach.points.length ? `<h3 class="chart-title">코치별 활동 회원 <span>코치 이름을 누르면 그 코치만 봅니다</span></h3>
      ${multiLineChart(byCoach.points, byCoach.series, '코치별 월별 활동 회원 수')}` : ''}
      ${books && !coach ? coachTable(hist) : ''}
      <p class="chart-note">${books
        ? `코치 장부 ${hist.books}권(${hist.coaches.map(esc).join(' · ')})의 월별 명부로 계산 · ${new Date(hist.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 불러옴. ${coach ? '' : '전체 활동 회원은 두 코치에게 등록한 사람도 한 번만 셉니다 (코치별 합보다 적을 수 있음). '}이탈은 이름 대신 암호화한 명단 키로 비교하며, 같은 이름의 다른 회원은 구분하지 못합니다. 이번 달 장부가 아직 입력 중이면 이번 달 이탈이 크게 보일 수 있습니다.`
        : `등록일자가 있는 ${dated}명으로 계산${undated ? ` (날짜 없는 ${undated}명 제외)` : ''}. 재등록은 한 회원으로 합쳐지고 시트에서 지워진 회원은 빠지므로, 과거 달일수록 실제보다 적게 보일 수 있습니다.`}${historyError ? ` <span style="color:var(--bad)">장부를 불러오지 못했습니다: ${esc(historyError)}</span>` : ''}</p>
      ${historyCheckTable()}
      ${points.length ? `<details class="chart-table"><summary>표로 보기</summary>
        <div class="table-wrap"><table><thead><tr><th>월</th><th>활동 회원</th><th>신규 등록</th>${splitJoins ? '<th>신규</th><th>재등록</th>' : ''}${churn ? '<th>이탈</th><th>이탈률</th>' : ''}${shownClasses.map((c) => `<th>이탈 ${esc(c.label)}</th>`).join('')}${split ? '<th>주니어</th><th>성인</th>' : ''}${byCoach ? byCoach.series.map((s) => `<th>${esc(s.label)}</th>`).join('') : ''}</tr></thead>
        <tbody>${points.slice().reverse().map((p) => {
          const c = byCoach && byCoach.points.find((q) => q.m === p.m);
          return `<tr><td>${esc(p.m)}</td><td>${p.active}</td><td>${p.added}</td>${splitJoins ? `<td>${p.newJoin}</td><td>${p.renew}</td>` : ''}${churn ? `<td>${p.left == null ? '—' : p.left}</td><td>${pct(p.rate)}</td>` : ''}${shownClasses.map((c) => `<td>${p['left' + c.k] == null ? '—' : `${p['left' + c.k]} <span class="muted-note">${pct(p['rate' + c.k])}</span>`}</td>`).join('')}${split ? `<td>${p.junior}</td><td>${p.adult}</td>` : ''}${byCoach ? byCoach.series.map((s) => `<td>${c ? c[s.key] : '—'}</td>`).join('') : ''}</tr>`;
        }).join('')}</tbody></table></div>
      </details>` : ''}
    </div>`;
  }

  // ---------- 회원구분 비율 (Dashboard) ----------
  // Each month's roster split by 회원구분 — 정회원 · 비회원 · WSC — as shares of 100%, from the
  // same coach books as 회원 추이 (byType = people per 회원구분 in one coach's month tab).
  // 월별 follows the 담당강사 filter and period above; 코치별 puts the coaches side by side.
  // Colours are the 이탈 chart's (CHURN_CLASSES), so a class keeps its colour across the page.
  const MIX_CLASSES = [{ k: 'M', label: '정회원' }, { k: 'N', label: '비회원' }, { k: 'J', label: 'WSC' }, { k: 'O', label: '그 외' }]
    .map((c) => Object.assign({}, c, { color: CHURN_CLASSES.find((x) => x.k === c.k).color }));
  // Same rule as memberClass_ in Months.gs; a blank cell arrives as "미분류" → 그 외.
  const typeClass = (t) => (isJuniorType(t) ? 'J' : /비회원/.test(t) ? 'N' : /회원/.test(t) ? 'M' : 'O');
  // One coach: their month tab's byType, which adds up to that coach's 활동 회원. Everyone: unique
  // people by class, so it adds up to 회원 추이's 활동 회원 — the script's peopleBy, or else the
  // next month's baseBy (last month's unique roster by class, sent for dropout). A month with
  // neither (the newest, before the script sends peopleBy) keeps the coaches' sum, flagged `summed`.
  function mixSeries(rows, coach) {
    const by = {};
    rows.filter((r) => !coach || r.coach === coach).forEach((r) => {
      const p = by[r.month] || (by[r.month] = { m: r.month, M: 0, N: 0, J: 0, O: 0, total: 0, summed: !coach });
      Object.entries(r.byType || {}).forEach(([t, n]) => { p[typeClass(t)] += n; p.total += n; });
    });
    if (!coach) {
      const totals = (historyCache && historyCache.totals) || [];
      const unique = (m) => { const d = totals.find((t) => t.month === m), next = totals.find((t) => t.month === ymAdd(m, 1));
        return (d && d.peopleBy) || (next && next.baseBy) || null; };
      Object.values(by).forEach((p) => {
        const u = unique(p.m);
        if (!u) return;
        Object.assign(p, { M: u.M || 0, N: u.N || 0, J: u.J || 0, O: u.O || 0, summed: false });
        p.total = p.M + p.N + p.J + p.O;
      });
    }
    return Object.keys(by).sort().map((m) => by[m]).filter((p) => p.total > 0);
  }
  const shareOf = (p, k) => (p && p.total ? p[k] / p.total : null);
  const pct0 = (r) => (r == null ? '—' : `${Math.round(100 * r)}%`);

  // 100% columns, one per month (stackedBarChart's geometry): shares on the axis, counts in the tooltip.
  function shareChart(points, classes, label, height = 190) {
    const W = 1500, H = height, L = 56, R = 34, T = 16, B = 34;
    const iw = W - L - R, ih = H - T - B, n = points.length;
    const band = iw / n, bw = Math.min(24, Math.max(3, band - 2));
    const y = (f) => T + ih - ih * f;
    const step = Math.ceil(n / 12);
    const bars = (p, i) => {
      const bx = L + band * i + (band - bw) / 2;
      const segs = classes.filter((c) => p[c.k] > 0);
      let base = 0;
      return segs.map((c, k) => {
        const f0 = base, f1 = base + p[c.k] / p.total; base = f1;
        const top = k === segs.length - 1;
        const y1 = y(f1) + (top ? 0 : 1), y0 = y(f0) - (k ? 1 : 0); // 2px of surface between segments
        if (y0 - y1 < 0.5) return '';
        const r = top ? Math.min(4, bw / 2, y0 - y1) : 0;
        return `<path d="M${bx.toFixed(1)},${(y1 + r).toFixed(1)} a${r},${r} 0 0 1 ${r},${-r} h${(bw - 2 * r).toFixed(1)} a${r},${r} 0 0 1 ${r},${r} V${y0.toFixed(1)} H${bx.toFixed(1)} Z" fill="${c.color}"/>`;
      }).join('');
    };
    const tipRows = (p) => classes.map((c) => [c.label, c.color, `${p[c.k]}명 · ${pct0(shareOf(p, c.k))}`]).concat([['합계', null, `${p.total}명`]]);
    return `<figure class="chart">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
        ${[0, 0.5, 1].map((f) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(f).toFixed(1)}" y2="${y(f).toFixed(1)}"/><text class="tick" x="${L - 8}" y="${(y(f) + 4).toFixed(1)}" text-anchor="end">${100 * f}%</text>`).join('')}
        ${points.map(bars).join('')}
        ${monthTicks(points, step).map((t) => `<text class="tick" x="${(L + band * t.i + band / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle">${esc(t.text)}</text>`).join('')}
        ${points.map((p, i) => `<rect class="hit" tabindex="0" data-x="${(L + band * i + band / 2).toFixed(1)}" data-y="${T}" data-label="${esc(p.m)}" data-rows="${esc(JSON.stringify(tipRows(p)))}" x="${(L + band * i).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ih}" fill="transparent"/>`).join('')}
      </svg>
      <div class="chart-tip" hidden></div>
    </figure>`;
  }

  // One horizontal 100% bar per coach, the shares written out beside it (never colour alone).
  function mixBars(list, classes) {
    return `<div class="mix-bars">${list.map(({ label, p }) => `<div class="mix-row">
      <span class="mix-name">${esc(label)}</span>
      <div class="mix-bar" role="img" aria-label="${esc(`${label}: ${classes.map((c) => `${c.label} ${p[c.k]}명`).join(', ')}`)}">${classes.filter((c) => p[c.k] > 0).map((c) => `<i style="flex:${p[c.k]} 0 0;background:${c.color}" title="${esc(`${c.label} ${p[c.k]}명 (${pct0(shareOf(p, c.k))})`)}"></i>`).join('')}</div>
      <span class="mix-vals">${classes.map((c) => `${esc(c.label)} <strong>${pct0(shareOf(p, c.k))}</strong> <span class="muted-note">${p[c.k]}명</span>`).join(' · ')} · 합계 ${p.total}명</span>
    </div>`).join('')}</div>`;
  }

  function mixPanel() {
    const rows = (historyCache && historyCache.months) || [];
    const hist = rows.length ? historyTrend(state.trendMonths, state.trendCoach) : null;
    if (!hist) return '';
    const coach = hist.coaches.includes(state.trendCoach) ? state.trendCoach : '';
    const points = mixSeries(rows, coach).filter(hist.inRange);
    if (!points.length) return '';
    const view = state.mixView === 'coach' ? 'coach' : 'month';
    const perCoach = hist.coaches.map((c) => ({ coach: c, current: hist.current.includes(c), points: mixSeries(rows, c).filter(hist.inRange) })).filter((c) => c.points.length);
    const classes = MIX_CLASSES.filter((c) => c.k !== 'O' || points.some((p) => p.O) || perCoach.some((x) => x.points.some((p) => p.O)));
    const last = points[points.length - 1];
    const who = coach ? `${esc(coach)} · ` : '';
    const chip = (v, l) => `<button class="chip ${view === v ? 'on' : ''}" data-mix="${v}">${l}</button>`;
    const cell = (p, k) => `${p[k]} <span class="muted-note">${pct0(shareOf(p, k))}</span>`;
    // Shares over the whole period: every month's people added up, then divided.
    const pooled = (pts) => pts.reduce((a, p) => { classes.forEach((c) => { a[c.k] += p[c.k]; }); a.total += p.total; return a; }, { M: 0, N: 0, J: 0, O: 0, total: 0 });
    let body;
    if (view === 'month') {
      body = `<h3 class="chart-title">${who}월별 회원구분 비율 <span>그 달 장부 명부의 회원 · 막대 하나 = 100%</span></h3>
      <div class="chart-legend">${classes.map((c) => `<span><i class="sq" style="background:${c.color}"></i>${esc(c.label)}</span>`).join('')}</div>
      ${shareChart(points, classes, '월별 회원구분 비율')}
      <details class="chart-table"><summary>표로 보기</summary>
        <div class="table-wrap"><table><thead><tr><th>월</th><th>회원</th>${classes.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
        <tbody>${points.slice().reverse().map((p) => `<tr><td>${esc(p.m)}</td><td>${p.total}</td>${classes.map((c) => `<td>${cell(p, c.k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      </details>`;
    } else {
      const m = hist.latest;
      const now = perCoach.map((c) => ({ label: c.coach + (c.current ? '' : ' (이전)'), p: c.points.find((p) => p.m === m) })).filter((x) => x.p);
      const all = mixSeries(rows, '').find((p) => p.m === m);
      if (all && now.length > 1) now.push({ label: '전체', p: all });
      body = `<h3 class="chart-title">코치별 회원구분 비율 · ${esc(m)} <span>그 달 장부 명부의 회원</span></h3>
      <div class="chart-legend">${classes.map((c) => `<span><i class="sq" style="background:${c.color}"></i>${esc(c.label)}</span>`).join('')}</div>
      ${now.length ? mixBars(now, classes) : `<p class="empty">${esc(m)} 장부가 아직 없습니다.</p>`}
      ${perCoach.filter((c) => c.points.length > 1).map((c) => `<h3 class="chart-title">${esc(c.coach)}${c.current ? '' : ' (이전)'} · 월별 <span>${c.points.length}개월</span></h3>
      ${shareChart(c.points, classes, `${c.coach} 월별 회원구분 비율`, 150)}`).join('')}
      <details class="chart-table"><summary>표로 보기</summary>
        <div class="table-wrap"><table><thead><tr><th>담당강사</th><th>${esc(m)} 회원</th>${classes.map((c) => `<th>${esc(c.label)} ${esc(m.slice(5))}월</th>`).join('')}${classes.map((c) => `<th>${esc(c.label)} 기간</th>`).join('')}</tr></thead>
        <tbody>${perCoach.map((c) => { const p = c.points.find((q) => q.m === m); const pool = pooled(c.points);
          return `<tr${c.current ? '' : ' style="color:var(--muted)"'}><td>${esc(c.coach)}${c.current ? '' : ' <span class="muted-note">(이전)</span>'}</td><td>${p ? p.total : '—'}</td>${classes.map((x) => `<td>${p ? cell(p, x.k) : '—'}</td>`).join('')}${classes.map((x) => `<td>${pct0(shareOf(pool, x.k))}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
      </details>`;
    }
    return `<div class="panel chart-panel">
      <div class="chart-head">
        <h2>회원구분 비율 <span class="muted-note">${who}${esc(last.m)} · ${classes.map((c) => `${esc(c.label)} ${pct0(shareOf(last, c.k))}`).join(' · ')} (${last.total}명)</span></h2>
        <div class="chips">${chip('month', '월별')}${chip('coach', '코치별')}</div>
      </div>
      ${body}
      <p class="chart-note">회원구분은 장부의 회원구분 칸 그대로입니다 (WSC = 주니어${classes.some((c) => c.k === 'O') ? ', 빈칸·그 밖의 값 = 그 외' : ''}). 인원 합계는 회원 추이의 활동 회원과 같습니다: 한 사람은 한 달에 한 번, 두 코치에게 등록한 사람도 전체에서는 한 번 셉니다${points.some((p) => p.summed) ? ` (${points.filter((p) => p.summed).map((p) => esc(p.m)).join(', ')}은 아직 코치별 합이라 두 코치에게 등록한 사람이 두 번 들어갑니다)` : ''}. ${view === 'month' ? '기간과 담당강사는 위 회원 추이에서 바꿉니다.' : `기간은 위 회원 추이에서 바꿉니다 · "기간" 열은 그 기간 모든 달을 합쳐 낸 비율입니다.`}</p>
    </div>`;
  }

  // ---------- Year over year (Dashboard) ----------
  // One line per year across 1월–12월, for the metric picked above the chart; follows the
  // 담당강사 filter. The latest three years are drawn (three hues stay apart for colour-blind
  // readers — this year blue, last year brass, the year before green); each keeps its colour
  // by recency, so this year is always blue.
  const YOY_METRICS = [
    { key: 'active', label: '활동 회원', flow: false },
    { key: 'newJoin', label: '신규', flow: true, split: true },
    { key: 'renew', label: '재등록', flow: true, split: true },
    { key: 'left', label: '이탈', flow: true },
    { key: 'rate', label: '이탈률', flow: false, pct: true },
  ];
  function yoyPanel() {
    const rows = (historyCache && historyCache.months) || [];
    if (!rows.length) return '';
    const coach = state.trendCoach && rows.some((r) => r.coach === state.trendCoach) ? state.trendCoach : '';
    const series = historySeries(rows, coach);
    const years = [...new Set(series.map((p) => p.m.slice(0, 4)))].sort().reverse();
    if (years.length < 2) return '';
    const shown = years.slice(0, 3);
    const metric = YOY_METRICS.find((m) => m.key === state.yoyMetric) || YOY_METRICS[0];
    const value = (p) => {
      if (!p) return null;
      if (metric.split && !p.split) return null;
      if (metric.key === 'rate') return p.rate == null ? null : +(100 * p.rate).toFixed(1);
      return p[metric.key] == null ? null : p[metric.key];
    };
    const at = (y, mo) => value(series.find((p) => p.m === `${y}-${String(mo).padStart(2, '0')}`));
    const points = Array.from({ length: 12 }, (_, i) => { const p = { m: String(i + 1) }; shown.forEach((y) => { p[y] = at(y, i + 1); }); return p; });
    const lines = shown.map((y, i) => ({ key: y, label: `${y}년`, color: SERIES_COLORS[i] }));
    const fmt = (v) => (metric.pct ? `${v}%` : `${v}명`);
    // Headline: flows compare the year to date, levels compare the latest month.
    const [cur, prev] = shown;
    let lastMo = 12; while (lastMo > 0 && at(cur, lastMo) == null) lastMo--;
    let head = '';
    if (lastMo) {
      if (metric.flow) {
        const sum = (y) => { let t = 0, any = false; for (let mo = 1; mo <= lastMo; mo++) { const v = at(y, mo); if (v != null) { t += v; any = true; } } return any ? t : null; };
        const a = sum(cur), b = sum(prev);
        head = `${cur}년 1–${lastMo}월 ${metric.label} ${a}명${b == null ? '' : ` · 전년 동기 ${b}명 (${a - b >= 0 ? '+' : ''}${a - b}${b ? `, ${a - b >= 0 ? '+' : ''}${((100 * (a - b)) / b).toFixed(1)}%` : ''})`}`;
      } else {
        const a = at(cur, lastMo), b = at(prev, lastMo);
        const d = b == null ? null : +(a - b).toFixed(1);
        head = `${lastMo}월 ${metric.label} ${fmt(a)}${b == null ? '' : ` · 전년 ${lastMo}월 ${fmt(b)} (${d >= 0 ? '+' : ''}${metric.pct ? d + '%p' : d + '명'})`}`;
      }
    }
    const chip = (m) => `<button class="chip ${m.key === metric.key ? 'on' : ''}" data-yoy="${m.key}">${esc(m.label)}</button>`;
    const cell = (v) => (v == null ? '—' : esc(fmt(v)));
    return `<div class="panel chart-panel">
      <div class="chart-head">
        <h2>전년 비교 <span class="muted-note">${coach ? esc(coach) + ' · ' : ''}${esc(head)}</span></h2>
        <div class="chips">${YOY_METRICS.map(chip).join('')}</div>
      </div>
      ${multiLineChart(points, lines, `연도별 월별 ${metric.label}`, { tick: (p) => `${p.m}월`, fmt })}
      <p class="chart-note">같은 달끼리 비교합니다. 그해 장부가 있는 코치만 세므로, 장부가 없는 달은 비어 있습니다.${years.length > 3 ? ` 최근 3년만 표시합니다 (${years.slice(3).join(', ')}년 제외).` : ''}${metric.split ? ' 신규·재등록은 등록분류로 나눕니다.' : ''}${metric.key === 'rate' ? ' 이탈률 = 이탈 ÷ 지난달 회원.' : ''} 담당강사 필터는 위 회원 추이에서 바꿉니다.</p>
      <details class="chart-table"><summary>표로 보기</summary>
        <div class="table-wrap"><table><thead><tr><th>월</th>${shown.map((y) => `<th>${y}년</th>`).join('')}<th>전년 대비</th></tr></thead>
        <tbody>${points.map((p) => { const a = p[cur], b = p[prev]; const d = a == null || b == null ? null : +(a - b).toFixed(1);
          return `<tr><td>${p.m}월</td>${shown.map((y) => `<td>${cell(p[y])}</td>`).join('')}<td>${d == null ? '—' : `<span style="color:${d < 0 ? 'var(--bad)' : 'inherit'}">${d > 0 ? '+' : ''}${d}${metric.pct ? '%p' : ''}</span>`}</td></tr>`; }).join('')}</tbody></table></div>
      </details>
    </div>`;
  }


  // ---------- Monthly revenue (Revenue view) ----------
  // 개인매출 per coach per month (owner, 2026-10-15): each monthly tab of a coach's book has a
  // cell labelled 개인매출 with the month's amount under it; the script reads it into the same
  // cache as 회원 추이 (Months.gs personalRevenue_). Rows counted before that (cache version
  // < 4) are incomplete and leave their month out; a tab with no 개인매출 cell is named in
  // the note rather than counted as 0.
  function revenueSeries(rows, coach) {
    const byMonth = {};
    rows.filter((r) => !coach || r.coach === coach).forEach((r) => {
      const p = byMonth[r.month] || (byMonth[r.month] = { m: r.month, revenue: 0, has: false, counted: true, missing: [] });
      if (!r.complete) { p.counted = false; return; }
      if (r.personal != null) { p.revenue += r.personal; p.has = true; }
      else if (r.personalMissing) p.missing.push(r.coach);
    });
    return Object.keys(byMonth).sort().map((m) => byMonth[m]).filter((p) => p.counted && p.has);
  }
  // "+120만 (+8.3%)": a change in won, short, red when down.
  function wonDiff(a, b) {
    if (a == null || b == null) return '—';
    const d = a - b;
    return `<span style="color:${d < 0 ? 'var(--bad)' : 'inherit'}">${d > 0 ? '+' : ''}${wonShort(d)}${b ? ` (${d > 0 ? '+' : ''}${((100 * d) / b).toFixed(1)}%)` : ''}</span>`;
  }

  function revenueCoachTable(perCoach, latest) {
    const prev = ymAdd(latest, -1), yearAgo = ymAdd(latest, -12);
    const at = (pts, m) => { const p = pts.find((q) => q.m === m); return p ? p.revenue : null; };
    const rows = perCoach.map(({ coach, current, points }) => {
      const cur = at(points, latest);
      const last12 = points.filter((p) => p.m > yearAgo && p.m <= latest);
      const total = last12.reduce((a, p) => a + p.revenue, 0);
      const peak = last12.reduce((a, p) => (p.revenue > a.revenue ? p : a), { revenue: 0, m: '' });
      return `<tr${current ? '' : ' style="color:var(--muted)"'}><td>${esc(coach)}${current ? '' : ' <span class="muted-note">(이전)</span>'}</td>
        <td>${cur == null ? '—' : wonFull(cur)}</td><td>${wonDiff(cur, at(points, prev))}</td><td>${wonDiff(cur, at(points, yearAgo))}</td>
        <td>${last12.length ? wonFull(total) : '—'}</td><td>${last12.length ? wonFull(Math.round(total / last12.length)) : '—'}</td>
        <td>${peak.m ? `${wonFull(peak.revenue)} <span class="muted-note">(${esc(peak.m)})</span>` : '—'}</td></tr>`;
    });
    return `<h3 class="chart-title">코치별 개인매출 <span>${esc(latest)} 장부 기준</span></h3>
      <div class="table-wrap"><table><thead><tr><th>담당강사</th><th>이번 달</th><th>전월 대비</th><th>전년 동월 대비</th><th>최근 12개월</th><th>월평균</th><th>12개월 최고</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>`;
  }

  // Every tab's 개인매출 as read, with the cell it came from and a link that opens the book on
  // that cell — so each figure can be checked against the sheet (owner, 2026-11-11).
  function revenueAuditTable(rows) {
    if (!rows.length) return '';
    const sorted = rows.slice().sort((a, b) => b.month.localeCompare(a.month) || String(a.coach).localeCompare(String(b.coach), 'ko'));
    const cell = (r) => {
      if (!r.complete) return '<span class="muted-note">다시 읽기 전</span>';
      if (!r.personalAt) return r.personalMissing ? '<span class="muted-note">개인매출 칸 없음</span>' : '—';
      const url = r.bookId && r.gid ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(r.bookId)}/edit#gid=${encodeURIComponent(r.gid)}&range=${encodeURIComponent(r.personalAt)}` : '';
      return url ? `<a href="${url}" target="_blank" rel="noopener">${esc(r.personalAt)}</a>` : esc(r.personalAt);
    };
    return `<details class="chart-table"><summary>탭별 개인매출 확인 (${sorted.length}개 탭)</summary>
      <p class="chart-note">각 금액을 읽은 칸입니다. 칸을 누르면 그 장부의 그 칸이 열립니다.</p>
      <div class="table-wrap"><table><thead><tr><th>월</th><th>담당강사</th><th>탭</th><th>개인매출</th><th>읽은 칸</th></tr></thead>
      <tbody>${sorted.map((r) => `<tr><td>${esc(r.month)}</td><td>${esc(r.coach)}</td><td>${esc(r.tab)}</td><td>${r.personal == null ? '—' : wonFull(r.personal)}</td><td>${cell(r)}</td></tr>`).join('')}</tbody></table></div>
    </details>`;
  }

  function revenuePanel() {
    loadMemberHistory();
    const rows = (historyCache && historyCache.months) || [];
    const hist = historyTrend(state.revMonths, state.revCoach);
    const coach = hist && hist.coaches.includes(state.revCoach) ? state.revCoach : '';
    const counted = rows.filter((r) => r.personal != null).length;
    const stale = rows.filter((r) => !r.complete).length;
    const who = coach ? `${esc(coach)} · ` : '';
    const rangeBtn = (v, l) => `<button class="chip ${state.revMonths === v ? 'on' : ''}" data-rev-range="${v}">${l}</button>`;
    const coachBtn = (v, l) => `<button class="chip ${coach === v ? 'on' : ''}" data-rev-coach="${esc(v)}">${esc(l)}</button>`;
    const refresh = scriptSource() ? `<button class="chip" id="btn-history" ${historyLoading ? 'disabled' : ''}>${historyLoading ? '읽는 중…' : '장부 새로고침'}</button>` : '';
    const error = historyError ? ` <span style="color:var(--bad)">장부를 불러오지 못했습니다: ${esc(historyError)}</span>` : '';
    if (!hist || !counted) {
      return `<div class="panel chart-panel">
        <div class="chart-head"><h2>개인매출 추이</h2><div class="chips">${refresh}</div></div>
        ${historyLoading ? progressBar() : ''}
        <p class="empty">아직 개인매출 기록이 없습니다. 코치 장부 월별 탭의 <b>개인매출</b> 칸(그 아래 금액)을 읽으려면 <b>장부 새로고침</b>을 누르세요 (처음 한 번은 모든 달을 다시 읽어 몇 분 걸립니다).${scriptSource() ? '' : ' 먼저 Members 탭에서 Apps Script 연결이 필요합니다.'}${error}</p>
        ${historyCheckTable()}
      </div>`;
    }
    const all = revenueSeries(rows, coach);
    const points = all.filter(hist.inRange);
    const perCoach = hist.coaches.map((c) => ({ coach: c, current: hist.current.includes(c), points: revenueSeries(rows, c) }));
    const byCoach = !coach && perCoach.length > 1 ? coachSeries({ perCoach, inRange: hist.inRange }, 'revenue') : null;
    const last = points[points.length - 1];
    const find = (m) => all.find((p) => p.m === m);
    const prev = last && find(ymAdd(last.m, -1)), yearAgo = last && find(ymAdd(last.m, -12));
    const inProgress = last && last.m === historyCache.current;
    const sum = points.reduce((a, p) => a + p.revenue, 0);
    // Tabs in range whose 개인매출 cell could not be found — shown, never counted as 0.
    const missing = rows.filter((r) => r.personalMissing && hist.inRange({ m: r.month }) && (!coach || r.coach === coach))
      .map((r) => `${r.coach} ${r.month}`).sort();
    return `<div class="panel chart-panel">
      <div class="chart-head">
        <h2>개인매출 추이 <span class="muted-note">${last ? `${who}${esc(last.m)} 개인매출 ${wonFull(last.revenue)}${inProgress ? ' (진행 중)' : ''}${prev ? ` · 전월 대비 ${wonDiff(last.revenue, prev.revenue)}${prev.missing.length ? ` <span title="${esc(prev.missing.join(', '))} 장부에 개인매출 칸 없음">(전월 일부 빠짐)</span>` : ''}` : ''}${yearAgo ? ` · 전년 동월 대비 ${wonDiff(last.revenue, yearAgo.revenue)}${yearAgo.missing.length ? ' (전년 일부 빠짐)' : ''}` : ''}${last.missing.length ? ' · 이번 달 일부 빠짐' : ''}` : ''}</span></h2>
        <div class="chips">${rangeBtn(12, '12개월')}${rangeBtn(24, '24개월')}${rangeBtn('all', '전체')}${refresh}</div>
      </div>
      ${historyLoading ? progressBar() : ''}
      ${stale && scriptSource() ? `<p class="chart-note">${stale}개 장부 탭은 개인매출을 읽기 전에 저장된 기록이라 빠져 있습니다. <button class="chip" id="btn-history-rebuild" ${historyLoading ? 'disabled' : ''}>장부 다시 읽기</button> <span class="muted-note">(몇 분 걸릴 수 있습니다)</span></p>` : ''}
      <div class="chips coach-chips"><span class="muted-note">담당강사</span>${coachBtn('', '전체')}${hist.current.map((c) => coachBtn(c, c)).join('')}${hist.coaches.filter((c) => !hist.current.includes(c)).map((c) => coachBtn(c, c + ' (이전)')).join('')}</div>
      ${points.length ? `
      <h3 class="chart-title">${who}월별 개인매출 <span>장부 월별 탭의 개인매출 · 기간 합계 ${wonFull(sum)} · 월평균 ${wonFull(Math.round(sum / points.length))}</span></h3>
      ${barChart(points, 'revenue', SERIES_COLORS[0], '월별 개인매출', { money: true })}`
      : `<p class="empty">${esc(coach)} 코치의 장부에 이 기간 개인매출 기록이 없습니다. 기간을 '전체'로 바꿔 보세요.</p>`}
      ${byCoach && byCoach.points.length ? `<h3 class="chart-title">코치별 개인매출 <span>코치 이름을 누르면 그 코치만 봅니다</span></h3>
      ${multiLineChart(byCoach.points, byCoach.series, '코치별 월별 개인매출', { money: true })}` : ''}
      ${!coach ? revenueCoachTable(perCoach, hist.latest) : ''}
      <p class="chart-note">코치 장부 ${hist.books}권(${hist.coaches.map(esc).join(' · ')})의 월별 탭마다 <b>개인매출</b> 칸 아래의 금액을 읽어 더했습니다.${missing.length ? ` 개인매출 칸을 찾지 못한 탭 ${missing.length}개는 빠져 있습니다: ${missing.slice(0, 6).map(esc).join(', ')}${missing.length > 6 ? ' …' : ''}.` : ''}${inProgress ? ' 이번 달은 장부가 입력 중이면 적게 보일 수 있습니다.' : ''} ${new Date(hist.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 불러옴.${error}</p>
      ${historyCheckTable()}
      ${revenueAuditTable(rows.filter((r) => hist.inRange({ m: r.month }) && hist.coaches.includes(r.coach) && (!coach || r.coach === coach)))}
      ${points.length ? `<details class="chart-table"><summary>표로 보기</summary>
        <div class="table-wrap"><table><thead><tr><th>월</th><th>개인매출</th>${byCoach ? byCoach.series.map((s) => `<th>${esc(s.label)}</th>`).join('') : ''}</tr></thead>
        <tbody>${points.slice().reverse().map((p) => {
          const c = byCoach && byCoach.points.find((q) => q.m === p.m);
          return `<tr><td>${esc(p.m)}</td><td>${wonFull(p.revenue)}${p.missing.length ? ` <span class="muted-note">(${p.missing.map(esc).join(', ')} 없음)</span>` : ''}</td>${byCoach ? byCoach.series.map((s) => `<td>${c && c[s.key] != null ? wonFull(c[s.key]) : '—'}</td>`).join('') : ''}</tr>`;
        }).join('')}</tbody></table></div>
      </details>` : ''}
    </div>`;
  }

  // ---------- 이번 달 매출 예측 (Revenue view, owner's ask 2026-12-01) ----------
  // 개인매출 is cash in: the 결제 금액 of the packages registered that month (checked: every
  // book tab's 개인매출 equals its rows' 결제 금액 summed by 등록일자). So the month is forecast as
  //   이미 결제 — rows of this month's tab with 등록일자 in the month,
  // + 재등록 예상 — each member's paid balance (잔여 세션) against the lessons still ahead this
  //   month: their bookings in the N월S grid from today and, past the last date that coach has
  //   booked, their pace over the last FC_PACE_WEEKS weeks. Whoever reaches 0 this month (or is
  //   at 0 and still coming, or has an unpaid package row) is expected to pay their latest
  //   package's 결제 금액 again, weighted by the 재등록률 chip,
  // + 신규 예상 — the 6-month average of 신규매출 from the books, less 신규 already paid.
  // This month's tab = the synced roster (the member sources follow the current tab); members
  // the new tab has not listed yet are taken from last month's tab (read live, loadRoster).
  const FC_PACE_WEEKS = 6, FC_ACTIVE_DAYS = 42;
  const fcLoaded = {};
  function forecastData(coach) {
    const t = ymd(new Date()), month = t.slice(0, 7), prev = ymAdd(month, -1); // local day: today() is UTC
    const monthEnd = `${month}-${String(new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate()).padStart(2, '0')}`;
    const money = (v) => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;
    const lt = (c) => c.lessonType || Sheets.lessonTypeOf(c);
    const coachesOf = (c) => String(c.coach || '').split(/\s*,\s*/).filter(Boolean);
    const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00') - Date.parse(a + 'T00:00:00')) / 864e5);

    // Fetch what is missing, once per page load: last month's tab and the schedule grids.
    if (!rosterCache[prev]) loadRoster(prev); // no-op until the 회원 추이 cache knows that month's tabs
    // Re-read a grid cached before it was finished: last month if read before this month began,
    // this month if read more than 6 hours ago (coaches keep booking ahead).
    const readAt = (schedCache && schedCache.readAt) || {};
    const staleAfter = { [prev]: new Date(`${month}-01T00:00:00`).toISOString(), [month]: new Date(Date.now() - 6 * 36e5).toISOString() };
    const needSched = [prev, month].filter((m) => !schedMonths().includes(m) || !readAt[m] || readAt[m] < staleAfter[m]);
    if (needSched.length && !schedLoading && !fcLoaded['s' + month] && scriptSource()) { fcLoaded['s' + month] = 1; loadSchedule(needSched, true); }

    const cur = Store.list('customers').filter((c) => c.sheetSyncedAt && typeof c.sessionsLeft === 'number' && !c.sheetRemovedAt);
    const before = (rosterCache[prev] && rosterCache[prev].rows) || [];
    const groups = new Map();
    const add = (c, from) => coachesOf(c).forEach((co) => {
      if (coach && co !== coach) return;
      const k = `${co}|${Sheets.personKey(labelOf('customers', c))}|${lt(c)}`;
      const g = groups.get(k) || { key: k, coach: co, person: k.split('|')[1], lesson: lt(c), cur: [], prev: [] };
      g[from].push(c); groups.set(k, g);
    });
    cur.forEach((c) => add(c, 'cur'));
    before.forEach((c) => { if (typeof c.sessionsLeft === 'number') add(c, 'prev'); });

    const bookings = schedBookings();
    const horizon = {}; // coach → last booked date this month
    bookings.forEach((b) => { if (b.date.startsWith(month) && (!horizon[b.coach] || b.date > horizon[b.coach])) horizon[b.coach] = b.date; });
    const paceFrom = addDays(t, -7 * FC_PACE_WEEKS), activeFrom = addDays(t, -FC_ACTIVE_DAYS);

    const paid = [], renewals = [], lapsed = [];
    for (const g of groups.values()) {
      g.cur.filter((c) => String(c.joined || '').startsWith(month)).forEach((c) => paid.push({ c, coach: g.coach, amount: money(c.payment), isNew: /신규/.test(c.registration || '') }));
      const rows = g.cur.length ? g.cur : g.prev;
      const fromTab = g.cur.length ? 'cur' : 'prev';
      const paidRows = rows.filter((c) => c.joined);
      const unpaid = rows.filter((c) => c.sessionsLeft > 0 && !c.joined);
      const balance = paidRows.reduce((a, c) => a + Math.max(0, c.sessionsLeft), 0);
      const latest = paidRows.slice().sort((a, b) => String(b.joined).localeCompare(String(a.joined)))[0] || rows[0];
      const amount = money((unpaid[0] || latest).payment);
      const mine = bookings.filter((b) => b.coach === g.coach && Sheets.personKey(b.name) === g.person && !!b.group === (g.lesson === '단체레슨'));
      // Sessions this month's tab has not counted yet: from today (its 당월 진행 covers the days
      // before); a member still on last month's tab has every booking of this month ahead.
      const from = fromTab === 'cur' ? t : `${month}-01`;
      const ahead = mine.filter((b) => b.date >= from && b.date <= monthEnd).map((b) => b.date).sort();
      const pace = mine.filter((b) => b.date >= paceFrom && b.date < t).length / FC_PACE_WEEKS;
      const lastBooked = horizon[g.coach] && horizon[g.coach] >= t ? horizon[g.coach] : addDays(t, -1);
      const paceDays = Math.max(0, dayDiff(lastBooked, monthEnd));
      const use = ahead.length + pace * paceDays / 7;
      const recent = mine.some((b) => b.date >= activeFrom && b.date <= monthEnd);
      const base = { g, name: labelOf('customers', latest), coach: g.coach, lesson: g.lesson, balance, ahead: ahead.length, pace, use, amount, fromTab };
      if (unpaid.length) { renewals.push(Object.assign(base, { status: 'unpaid', when: '' })); continue; }
      if (balance <= 0) {
        if (recent) renewals.push(Object.assign(base, { status: 'zero', when: '' }));
        else lapsed.push(base);
        continue;
      }
      if (use < balance) continue;
      // The day the balance runs out: the balance-th booking ahead, else extrapolated at pace.
      const when = ahead.length >= balance ? ahead[balance - 1]
        : addDays(lastBooked, Math.min(paceDays, Math.ceil((balance - ahead.length) / pace * 7)));
      renewals.push(Object.assign(base, { status: 'runout', when }));
    }
    const order = ['unpaid', 'zero', 'runout'];
    renewals.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || String(a.when).localeCompare(String(b.when)) || a.coach.localeCompare(b.coach, 'ko'));

    // 신규: average 신규매출 of the last 6 finished months in the books.
    const hist = ((historyCache && historyCache.months) || []).filter((r) => (!coach || r.coach === coach) && r.month < month && r.month >= ymAdd(month, -6));
    const histMonths = new Set(hist.map((r) => r.month)).size;
    const newAvg = histMonths ? hist.reduce((a, r) => a + (r.revNew || 0), 0) / histMonths : 0;
    const paidSum = paid.reduce((a, p) => a + p.amount, 0);
    const paidNew = paid.filter((p) => p.isNew).reduce((a, p) => a + p.amount, 0);
    const expectedNew = Math.max(0, newAvg - paidNew);
    const rate = state.fcRate == null ? 0.8 : state.fcRate;
    const renewAll = renewals.reduce((a, r) => a + r.amount, 0);
    const byCoach = {};
    const bc = (co) => byCoach[co] || (byCoach[co] = { coach: co, paid: 0, renew: 0, n: 0, newAvg: 0, paidNew: 0 });
    paid.forEach((p) => { bc(p.coach).paid += p.amount; if (p.isNew) bc(p.coach).paidNew += p.amount; });
    renewals.forEach((r) => { bc(r.coach).renew += r.amount; bc(r.coach).n++; });
    hist.forEach((r) => { bc(r.coach).newAvg += (r.revNew || 0) / histMonths; });
    return {
      month, prev, t, monthEnd, daysLeft: dayDiff(t, monthEnd) + 1, paid, paidSum, renewals, lapsed, renewAll, rate,
      renewExp: renewAll * rate, newAvg, paidNew, expectedNew, total: paidSum + renewAll * rate + expectedNew,
      high: paidSum + renewAll + expectedNew, histMonths,
      coaches: Object.values(byCoach).sort((a, b) => a.coach.localeCompare(b.coach, 'ko')),
      waiting: {
        roster: rosterCache[prev] ? rosterCache[prev].loading : rosterMonths().includes(prev) && !!scriptSource(),
        rosterErr: rosterCache[prev] && rosterCache[prev].errors && rosterCache[prev].errors.join(' · '),
        sched: needSched,
        horizon,
      },
    };
  }

  function forecastPanel() {
    loadMemberHistory();
    const coach = state.revCoach || '';
    const F = forecastData(coach);
    const rate = F.rate, pct = `${Math.round(rate * 100)}%`;
    const card = (n, l, sub) => `<div class="card"><div class="num" style="font-size:28px">${n}</div><div class="label">${l}</div>${sub ? `<div class="muted-note" style="margin-top:4px">${sub}</div>` : ''}</div>`;
    const rateBtn = (v) => `<button class="chip ${Math.abs(rate - v) < 1e-9 ? 'on' : ''}" data-fc-rate="${v}">${Math.round(v * 100)}%</button>`;
    const coaches = [...new Set(Store.list('customers').filter((c) => c.sheetSyncedAt && typeof c.sessionsLeft === 'number').flatMap((c) => String(c.coach || '').split(/\s*,\s*/)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    const coachBtn = (v, l) => `<button class="chip ${coach === v ? 'on' : ''}" data-rev-coach="${esc(v)}">${esc(l)}</button>`;
    const histRows = (historyCache && historyCache.months) || [];
    const series = revenueSeries(histRows, coach);
    const at = (m) => { const p = series.find((q) => q.m === m); return p ? p.revenue : null; };
    const lastM = at(F.prev), yearAgo = at(ymAdd(F.month, -12));
    const bookNow = at(F.month); // the books' own 개인매출 for this month so far
    const W = F.waiting;
    const notes = [];
    if (W.roster) notes.push(`${F.prev} 명부 읽는 중… (이번 달 탭에 아직 없는 회원은 지난달 잔여 세션으로 계산합니다)`);
    if (W.rosterErr) notes.push(`<span style="color:var(--bad)">${esc(W.rosterErr)}</span>`);
    if (W.sched.length) notes.push(schedLoading ? `스케줄 ${esc(schedLoading)} 읽는 중… (1분 정도 걸립니다)` : `스케줄 ${esc(W.sched.join(', '))}을(를) 아직 읽지 않아 예약이 빠져 있습니다. <button class="chip" id="btn-fc-sched">스케줄 불러오기</button>`);
    if (schedError) notes.push(`<span style="color:var(--bad)">스케줄을 불러오지 못했습니다: ${esc(schedError)}</span>`);
    const statusPill = (r) => (r.status === 'unpaid' ? '<span class="pill warn">결제 대기 (등록일자 없음)</span>'
      : r.status === 'zero' ? '<span class="pill bad">잔여 0 · 아직 재등록 안 함</span>'
      : `<span class="pill info">${esc(r.when.slice(5).replace('-', '/'))} 소진 예상</span>`);
    const fmtPace = (p) => (p ? `${p.toFixed(1)}회/주` : '—');
    const horizonNote = Object.entries(W.horizon).filter(([c]) => !coach || c === coach).map(([c, d]) => `${esc(c)} ${d.slice(5).replace('-', '/')}`).join(' · ');
    return `<div class="panel chart-panel">
      <div class="chart-head">
        <h2>이번 달 매출 예측 <span class="muted-note">${F.month.replace('-', '년 ')}월 · ${F.t.slice(5).replace('-', '/')} 기준 · 남은 ${F.daysLeft}일${coach ? ` · ${esc(coach)}` : ''}</span></h2>
        <div class="chips"><span class="muted-note">재등록률</span>${[1, 0.9, 0.8, 0.7, 0.6].map(rateBtn).join('')}</div>
      </div>
      ${coaches.length > 1 ? `<div class="chips coach-chips"><span class="muted-note">담당강사</span>${coachBtn('', '전체')}${coaches.map((c) => coachBtn(c, c)).join('')}</div>` : ''}
      ${notes.length ? `<p class="chart-note">${notes.join('<br>')}</p>` : ''}
      <div class="cards">
        ${card(wonShort(F.total), '예상 매출', `범위 ${wonShort(F.paidSum)} ~ ${wonShort(F.high)}`)}
        ${card(wonShort(F.paidSum), '이미 결제', `${F.paid.length}건${bookNow != null ? ` · 장부 개인매출 ${wonShort(bookNow)}` : ''}`)}
        ${card(wonShort(F.renewExp), `재등록 예상 (${pct})`, `${F.renewals.length}명 · 전원 재등록 시 ${wonShort(F.renewAll)}`)}
        ${card(wonShort(F.expectedNew), '신규 예상', `최근 ${F.histMonths}개월 평균 ${wonShort(F.newAvg)}${F.paidNew ? ` − 이미 결제 ${wonShort(F.paidNew)}` : ''}`)}
      </div>
      <p class="chart-note" style="margin-top:-8px">지난달 실적 ${lastM == null ? '—' : `${wonFull(lastM)} (예상과의 차이 ${wonDiff(F.total, lastM)})`} · 전년 동월 ${yearAgo == null ? '—' : `${wonFull(yearAgo)} (예상과의 차이 ${wonDiff(F.total, yearAgo)})`}</p>
      ${!coach && F.coaches.length > 1 ? `<div class="table-wrap" style="margin-bottom:14px"><table><thead><tr><th>담당강사</th><th>이미 결제</th><th>재등록 대상</th><th>재등록 예상 (${pct})</th><th>신규 예상</th><th>예상 매출</th><th>지난달 실적</th></tr></thead><tbody>
        ${F.coaches.map((c) => {
          const nw = Math.max(0, c.newAvg - c.paidNew);
          const prevC = revenueSeries(histRows, c.coach).find((p) => p.m === F.prev);
          return `<tr><td>${esc(c.coach)}</td><td>${wonFull(c.paid)}</td><td>${c.n}명</td><td>${wonFull(c.renew * rate)}</td><td>${wonFull(nw)}</td><td><b>${wonFull(c.paid + c.renew * rate + nw)}</b></td><td>${prevC ? wonFull(prevC.revenue) : '—'}</td></tr>`;
        }).join('')}
      </tbody></table></div>` : ''}
      <h3 class="chart-title">이번 달 재등록 예상 회원 <span>${F.renewals.length}명 · 결제 대기 → 잔여 0 → 소진 예상일 순</span></h3>
      ${F.renewals.length ? `<div class="table-wrap"><table><thead><tr><th>회원명</th><th>담당강사</th><th>레슨</th><th>상태</th><th>잔여 세션</th><th>이번 달 남은 예약</th><th>최근 ${FC_PACE_WEEKS}주 페이스</th><th>예상 금액</th></tr></thead><tbody>
        ${F.renewals.map((r) => `<tr><td><strong>${esc(r.name)}</strong>${r.fromTab === 'prev' ? ' <span class="muted-note" title="이번 달 탭에 아직 없어 지난달 탭의 잔여 세션으로 계산">(지난달 탭)</span>' : ''}</td><td>${esc(r.coach)}</td><td>${esc(r.lesson)}</td><td>${statusPill(r)}</td><td>${r.balance}</td><td>${r.ahead}</td><td>${fmtPace(r.pace)}</td><td>${r.amount ? wonFull(r.amount) : '<span class="muted-note">결제 금액 없음</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">이번 달 안에 잔여 세션이 끝날 회원이 없습니다.</p>'}
      ${F.paid.length ? `<details class="chart-table"><summary>이번 달 이미 결제 (${F.paid.length}건 · ${wonFull(F.paidSum)})</summary>
        <div class="table-wrap"><table><thead><tr><th>회원명</th><th>담당강사</th><th>등록일자</th><th>등록분류</th><th>등록회수</th><th>결제 금액</th></tr></thead><tbody>
        ${F.paid.slice().sort((a, b) => String(a.c.joined).localeCompare(String(b.c.joined))).map((p) => `<tr><td>${esc(labelOf('customers', p.c))}</td><td>${esc(p.coach)}</td><td>${esc(p.c.joined)}</td><td>${esc(p.c.registration || '')}</td><td>${p.c.sessionsTotal ?? ''}</td><td>${wonFull(p.amount)}</td></tr>`).join('')}
        </tbody></table></div></details>` : ''}
      ${F.lapsed.length ? `<details class="chart-table"><summary>잔여 0인데 최근 ${FC_ACTIVE_DAYS}일 예약이 없는 회원 ${F.lapsed.length}명 — 예측에서 뺐습니다</summary>
        <p class="muted-note">${F.lapsed.map((r) => `${esc(r.name)} (${esc(r.coach)})`).join(' · ')}</p></details>` : ''}
      <p class="chart-note">개인매출은 그 달 등록일자로 들어온 결제 금액의 합이라, <b>예상 매출 = 이미 결제 + 재등록 예상 × 재등록률 + 신규 예상</b>으로 계산합니다.
        회원마다 잔여 세션을 이번 달 스케줄(N월S)의 남은 예약과 비교하고, 코치가 예약을 채워 둔 날짜${horizonNote ? ` (${horizonNote})` : ''} 이후는 최근 ${FC_PACE_WEEKS}주 예약 페이스로 채웁니다.
        이번 달 안에 0이 되는 회원, 이미 0인데 최근 ${FC_ACTIVE_DAYS}일 안에 예약이 있는 회원, 등록일자 없이 패키지가 준비된 회원(결제 대기)은 가장 최근 결제 금액으로 다시 등록한다고 봅니다.
        범위의 아래는 이미 결제한 금액, 위는 전원 재등록입니다. 잔여 세션은 마지막 Sync 기준이라, 장부의 당월 진행 세션이 늦게 입력되면 소진이 늦게 잡힙니다.</p>
    </div>`;
  }

  // Year over year for 개인매출: one line per year across 1월–12월, following the 담당강사
  // filter of 개인매출 추이; the headline compares the year to date with the same months last year.
  function revenueYoyPanel() {
    const rows = (historyCache && historyCache.months) || [];
    if (!rows.some((r) => r.personal != null)) return '';
    const coach = state.revCoach && rows.some((r) => r.coach === state.revCoach) ? state.revCoach : '';
    const series = revenueSeries(rows, coach);
    const years = [...new Set(series.map((p) => p.m.slice(0, 4)))].sort().reverse();
    if (years.length < 2) return '';
    const shown = years.slice(0, 3);
    const at = (y, mo) => { const p = series.find((q) => q.m === `${y}-${String(mo).padStart(2, '0')}`); return p ? p.revenue : null; };
    const points = Array.from({ length: 12 }, (_, i) => { const p = { m: String(i + 1) }; shown.forEach((y) => { p[y] = at(y, i + 1); }); return p; });
    const lines = shown.map((y, i) => ({ key: y, label: `${y}년`, color: SERIES_COLORS[i] }));
    const [cur, prev] = shown;
    let lastMo = 12; while (lastMo > 0 && at(cur, lastMo) == null) lastMo--;
    let head = '';
    if (lastMo) {
      const sum = (y) => { let t = 0, any = false; for (let mo = 1; mo <= lastMo; mo++) { const v = at(y, mo); if (v != null) { t += v; any = true; } } return any ? t : null; };
      const a = sum(cur), b = sum(prev);
      head = `${cur}년 1–${lastMo}월 개인매출 ${wonFull(a)}${b == null ? '' : ` · 전년 동기 ${wonFull(b)} (${wonDiff(a, b)})`}`;
    }
    return `<div class="panel chart-panel">
      <div class="chart-head">
        <h2>개인매출 전년 비교 <span class="muted-note">${coach ? esc(coach) + ' · ' : ''}${head}</span></h2>
      </div>
      ${multiLineChart(points, lines, '연도별 월별 개인매출', { tick: (p) => `${p.m}월`, money: true })}
      <p class="chart-note">같은 달끼리 비교합니다. 개인매출을 읽은 장부만 세므로, 기록이 없는 달은 비어 있습니다.${years.length > 3 ? ` 최근 3년만 표시합니다 (${years.slice(3).join(', ')}년 제외).` : ''} 담당강사 필터는 위 개인매출 추이에서 바꿉니다.</p>
      <details class="chart-table"><summary>표로 보기</summary>
        <div class="table-wrap"><table><thead><tr><th>월</th>${shown.map((y) => `<th>${y}년</th>`).join('')}<th>전년 대비</th></tr></thead>
        <tbody>${points.map((p) => `<tr><td>${p.m}월</td>${shown.map((y) => `<td>${p[y] == null ? '—' : wonFull(p[y])}</td>`).join('')}<td>${wonDiff(p[cur], p[prev])}</td></tr>`).join('')}</tbody></table></div>
      </details>
    </div>`;
  }

  // ---------- Views ----------
  const state = { view: 'dashboard', q: '', filter: '', trendMonths: 12, trendCoach: '', yoyMetric: 'active', revMonths: 12, revCoach: '', tables: {
    members: { sort: { k: 'name', dir: 1 }, colFilters: {}, initial: 20, limit: 20 },
    leads: { sort: { k: 'inqDate', dir: -1 }, colFilters: {}, initial: 10, limit: 10 },
  } };
  const tbl = (key) => state.tables[key];
  state.tables.calls = { initial: 20, limit: 20 }; // Call log (newest first)
  state.tables.roster = { sort: { k: 'name', dir: 1 }, colFilters: {}, initial: 50, limit: 50 }; // Members → 월 선택 (a past month)
  state.tables.club = { sort: { k: 'clubEnd', dir: -1 }, colFilters: {}, initial: 10, limit: 10 };
  state.tables.sched = { sort: { k: 'count', dir: -1 }, colFilters: {}, initial: 25, limit: 25 }; // 스케줄 → 회원별
  state.tables.schedtime = { sort: { k: 'time', dir: 1 }, colFilters: {}, initial: 40, limit: 40 }; // 스케줄 → 시간별
  // Footer paging: "+20 더 보기" grows the limit by 20; "접기" returns to the initial count.
  function pageFooter(ts, shownCount, total, key, label) {
    const more = total - shownCount;
    return `${more > 0 ? `<strong>${shownCount}</strong> / ${total}${label}` : `합계: <strong>${total}${label}</strong>`}` +
      (more > 0 ? ` <button class="ghost" data-page="${key}" data-step="20" style="margin-left:12px;font-size:12px">+ ${Math.min(20, more)}${label} 더 보기</button>` : '') +
      (ts.limit > ts.initial ? ` <button class="ghost" data-page="${key}" data-step="reset" style="margin-left:6px;font-size:12px">접기 · 처음 ${ts.initial}${label}만</button>` : '');
  }
  const isLead = (c) => c.source === 'inquiry';
  const isClub = (c) => c.source === 'clubdb';
  // The 문의 list: open leads plus members who came in through an inquiry (inqLabel, set by Sync).
  const inquired = (c) => isLead(c) || !!c.inqLabel;

  // ---------- Schedule (Schedule.gs → ?action=schedule) ----------
  // The coaches' `N월S` grids, one booking per filled cell. The script opens both yearly
  // books for this, which takes the better part of a minute, so a month is fetched once and
  // kept in localStorage: the page draws from the cache immediately and re-renders when a
  // month it has never seen arrives. 새로고침 re-reads the weeks on screen.
  const SCHEDULE_KEY = 'wellperion-squash.schedule';
  let schedCache = null, schedLoading = '', schedError = '';
  try { schedCache = JSON.parse(localStorage.getItem(SCHEDULE_KEY) || 'null'); } catch (e) { schedCache = null; }
  if (schedCache && !Array.isArray(schedCache.bookings)) schedCache = null;
  const schedMonths = () => (schedCache && schedCache.months) || [];
  const schedBookings = () => (schedCache && schedCache.bookings) || [];
  // Which books a cached month was read with: 'current' = the coaches teaching now,
  // 'all' = plus the books of past years and coaches who have left (Schedule.gs ?books=all).
  const schedScopes = () => (schedCache && schedCache.scopes) || {};

  // Local calendar days: toISOString() would shift every date a day back in KST.
  const ymd = (d) => `${d.getFullYear()}-${('0' + (d.getMonth() + 1)).slice(-2)}-${('0' + d.getDate()).slice(-2)}`;
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const mondayOf = (iso) => { const d = new Date(iso + 'T00:00:00'); return addDays(iso, -((d.getDay() + 6) % 7)); };
  const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
  // '9월 3주' for the week starting that Monday. The month is the one holding the week's
  // Thursday, so a week straddling two months counts in the month most of it falls in, and
  // the ordinal is that Thursday's place in the month (1st–7th = 1주, 8th–14th = 2주, …).
  function weekLabel(monday) {
    const thu = addDays(monday, 3);
    return `${Number(thu.slice(5, 7))}월 ${Math.ceil(Number(thu.slice(8, 10)) / 7)}주`;
  }
  // The cache stamps itself in UTC (toISOString); show it in the reader's own clock.
  const localStamp = (iso) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? String(iso).replace('T', ' ').slice(0, 16) : `${ymd(d)} ${('0' + d.getHours()).slice(-2)}:${('0' + d.getMinutes()).slice(-2)}`;
  };

  async function loadSchedule(months, force) {
    const all = !!state.schedAll;
    // A month cached without the former coaches is re-read when 이전 강사 is switched on.
    const want = months.filter((m) => force || !schedMonths().includes(m) || (all && schedScopes()[m] !== 'all'));
    if (!want.length || schedLoading || !scriptSource()) return;
    schedLoading = want.join(', '); schedError = '';
    if (state.view === 'schedule') render();
    try {
      const j = await socialCall('schedule', Object.assign({ months: want.join(',') }, all ? { books: 'all' } : {}));
      const kept = schedBookings().filter((b) => !want.includes(String(b.date).slice(0, 7)));
      const scopes = Object.assign({}, schedScopes());
      for (const m of want) scopes[m] = j.scope === 'all' ? 'all' : 'current';
      // When each month was last read: a month read while it was still running misses later bookings.
      const readAt = Object.assign({}, schedCache && schedCache.readAt);
      for (const m of want) readAt[m] = new Date().toISOString();
      schedCache = {
        at: new Date().toISOString(),
        months: schedMonths().filter((m) => !want.includes(m)).concat(want).sort(),
        scopes,
        readAt,
        coaches: j.coaches || [],
        missing: j.missing || [],
        bookings: kept.concat(j.bookings || []),
      };
      try { localStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedCache)); } catch (e) { /* quota: the cache is a nicety */ }
    } catch (err) {
      schedError = err.message || String(err);
    } finally {
      schedLoading = '';
      if (state.view === 'schedule' || state.view === 'dashboard' || state.view === 'revenue') render();
    }
  }

  // The days the 회원별 table counts over: the week on screen, its month, or everything
  // cached. Returns { from, to, months, weeks, label }.
  function schedScope() {
    const weekStart = state.weekStart || (state.weekStart = mondayOf(today()));
    if (state.schedRange === 'week') {
      return { from: weekStart, to: addDays(weekStart, 6), months: [weekStart.slice(0, 7), addDays(weekStart, 6).slice(0, 7)], weeks: 1, label: `${weekLabel(weekStart)} (${weekStart.replace(/-/g, '.')} ~ ${addDays(weekStart, 6).replace(/-/g, '.')})` };
    }
    if (state.schedRange === 'all') {
      const dates = schedBookings().map((b) => b.date).sort();
      const from = dates[0] || weekStart, to = dates[dates.length - 1] || weekStart;
      return { from, to, months: schedMonths(), weeks: Math.max(1, Math.round((new Date(to) - new Date(from)) / 6048e5) + 1), label: `읽어둔 전체 (${esc(schedMonths().join(', '))})` };
    }
    const m = weekStart.slice(0, 7); // default: the month the week on screen belongs to
    const last = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
    return { from: `${m}-01`, to: `${m}-${last}`, months: [m], weeks: last / 7, label: `${m.replace('-', '년 ')}월` };
  }

  /** Bookings in the current scope, after the coach filter. */
  function scopedBookings() {
    const s = schedScope();
    return schedBookings().filter((b) => b.date >= s.from && b.date <= s.to && (!state.schedCoach || b.coach === state.schedCoach));
  }

  // Every member record's person key, so a booked name can be told from a walk-in or a
  // 체험: the same personKey the Members table counts people with.
  function memberIndex() {
    const idx = new Map();
    for (const c of Store.list('customers')) {
      if (isLead(c) || isClub(c)) continue;
      const k = Sheets.personKey(labelOf('customers', c));
      if (k && !idx.has(k)) idx.set(k, c);
    }
    return idx;
  }

  /**
   * One row per 회원 (the name as the sheet spells it, per coach) or per 사람 (that name's
   * personKey, so 'Augustus1' and 'Augustus', '김무건(단체)' and '김무건' are one) — the same
   * record/person rule the Members table counts by.
   */
  function bookingRows(mode) {
    const idx = memberIndex();
    const rows = new Map();
    for (const b of scopedBookings()) {
      const person = Sheets.personKey(b.name);
      const key = mode === 'person' ? person : `${b.name}|${b.coach}`;
      let r = rows.get(key);
      if (!r) rows.set(key, r = {
        id: 'sch:' + key, name: b.name, person,
        spellings: new Set(), spellCount: {}, coaches: new Set(), count: 0, solo: 0, group: 0,
        days: {}, times: {}, morning: 0, day: 0, evening: 0, first: '', last: '',
      });
      r.spellings.add(b.name);
      r.spellCount[b.name] = (r.spellCount[b.name] || 0) + 1;
      r.coaches.add(b.coach);
      r.count++;
      if (b.group) r.group++; else r.solo++;
      r.days[WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7]] = (r.days[WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7]] || 0) + 1;
      r.times[b.time] = (r.times[b.time] || 0) + 1;
      const hour = Number(b.time.slice(0, 2));
      if (hour < 12) r.morning++; else if (hour < 17) r.day++; else r.evening++;
      if (!r.first || b.date < r.first) r.first = b.date;
      if (!r.last || b.date > r.last) r.last = b.date;
    }
    const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || ['', 0];
    const weeks = schedScope().weeks;
    return Array.from(rows.values()).map((r) => {
      const [topDay, topDayN] = top(r.days), [topTime, topTimeN] = top(r.times);
      const rec = idx.get(r.person);
      // 사람 mode: label the row with the spelling the sheet uses most (the person key is
      // lower-cased and stripped — 'augustus' — which is a key, not a name).
      // Prefer a spelling with no disambiguating digit ('한세아' over '한세아2'), then the
      // one the sheet uses most, then the shortest.
      const plain = (n) => (/\d/.test(n) ? 1 : 0);
      const common = Object.entries(r.spellCount).sort((a, b) => plain(a[0]) - plain(b[0]) || b[1] - a[1] || a[0].length - b[0].length)[0];
      return Object.assign(r, {
        name: mode === 'person' && common ? common[0] : r.name,
        coachList: Array.from(r.coaches).sort().join(', '),
        spellingList: Array.from(r.spellings).sort().join(', '),
        perWeek: Math.round((r.count / weeks) * 10) / 10,
        topDay, topDayN, topTime, topTimeN,
        member: !!rec, customerId: rec ? rec.id : '',
      });
    });
  }

  const SCHED_COLUMNS = [
    { h: '회원', k: 'name', v: (r) => r.name, f: (r) => `<strong>${esc(r.name)}</strong>${r.spellingList !== r.name ? `<div class="sub" style="font-size:11px;color:var(--muted)">${esc(r.spellingList)}</div>` : ''}` },
    { h: '강사', k: 'coachList', v: (r) => r.coachList, f: (r) => esc(r.coachList) },
    { h: '예약', k: 'count', v: (r) => r.count, f: (r) => `<strong>${r.count}</strong>회` },
    { h: '주당', k: 'perWeek', v: (r) => r.perWeek, f: (r) => r.perWeek.toFixed(1) },
    { h: '개인 · 단체', k: 'solo', v: (r) => r.solo, f: (r) => `${r.solo} · ${r.group}` },
    { h: '주요 요일', k: 'topDay', v: (r) => r.topDayN, f: (r) => (r.topDay ? `${esc(r.topDay)} <span class="pill">${r.topDayN}</span>` : '—') },
    { h: '주요 시간', k: 'topTime', v: (r) => r.topTimeN, f: (r) => (r.topTime ? `${esc(r.topTime)} <span class="pill">${r.topTimeN}</span>` : '—') },
    { h: '오전 · 낮 · 저녁', k: 'evening', v: (r) => r.evening, f: (r) => `${r.morning} · ${r.day} · ${r.evening}` },
    { h: '첫 예약', k: 'first', v: (r) => r.first, f: (r) => fmtDate(r.first) },
    { h: '마지막 예약', k: 'last', v: (r) => r.last, f: (r) => fmtDate(r.last) },
    { h: '시트 회원', k: 'member', v: (r) => (r.member ? 1 : 0), f: (r) => (r.member ? '○' : '<span style="color:var(--muted)">—</span>') },
  ];

  // The buckets an average is taken over: every Monday-week, or every calendar month, that
  // the range touches. Empty buckets count — a week nobody came is a 0, not a missing value.
  function schedBuckets(unit) {
    const s = schedScope();
    // Only months that were actually read: with 전체 the range can span months nobody has
    // fetched, and counting those as zero weeks would quietly halve every average.
    const known = schedMonths();
    const seen = (m) => !known.length || known.includes(m);
    const out = [];
    if (unit === 'month') {
      for (let m = s.from.slice(0, 7); m <= s.to.slice(0, 7) && out.length < 60; m = ymAdd(m, 1)) if (seen(m)) out.push(m);
    } else {
      for (let d = mondayOf(s.from); d <= s.to && out.length < 300; d = addDays(d, 7)) {
        if (seen(d.slice(0, 7)) || seen(addDays(d, 6).slice(0, 7))) out.push(d);
      }
    }
    return out.length ? out : [s.from.slice(0, unit === 'month' ? 7 : 10)];
  }
  const bucketKey = (date, unit) => (unit === 'month' ? date.slice(0, 7) : mondayOf(date));

  /** Bookings and distinct people per week (or per month), averaged over the range. */
  function avgOver(list, unit) {
    const buckets = schedBuckets(unit);
    const people = new Map(buckets.map((b) => [b, new Set()]));
    for (const b of list) {
      const set = people.get(bucketKey(b.date, unit));
      if (set) set.add(Sheets.personKey(b.name));
    }
    const n = buckets.length;
    const round1 = (v) => Math.round(v * 10) / 10;
    return {
      n,
      bookings: round1(list.length / n),
      people: round1(Array.from(people.values()).reduce((a, s) => a + s.size, 0) / n),
    };
  }
  const avgCell = (a) => `${a.bookings.toFixed(1)} <span style="color:var(--muted)">·</span> ${a.people.toFixed(1)}`;
  const round1 = (v) => Math.round(v * 10) / 10;

  /** Every date of the range that belongs to a month actually read. */
  function schedDates() {
    const s = schedScope();
    const known = schedMonths();
    const out = [];
    for (let d = s.from; d <= s.to && out.length < 800; d = addDays(d, 1)) {
      if (!known.length || known.includes(d.slice(0, 7))) out.push(d);
    }
    return out;
  }

  /**
   * Per-date averages. Two denominators, because they answer different questions:
   *   ran   — the dates this slot actually ran on ("when 17:00 runs, 5.3 people come")
   *   daily — every date in the period ("17:00 carries 4.2 bookings a day on average")
   * Both are given per week and per month, which is the same figure seen through the
   * weekly and the monthly window: a partial week or month has fewer days in it.
   */
  function perDate(list, dates) {
    const days = dates.length || 1;
    const ranDates = new Set(list.map((b) => b.date));
    const ran = ranDates.size || 1;
    const people = new Map();
    for (const b of list) {
      const set = people.get(b.date) || people.set(b.date, new Set()).get(b.date);
      set.add(Sheets.personKey(b.name));
    }
    const peopleSum = Array.from(people.values()).reduce((a, s) => a + s.size, 0);
    return {
      ranDays: ranDates.size,
      days,
      ranBookings: round1(list.length / ran), ranPeople: round1(peopleSum / ran),
      dayBookings: round1(list.length / days), dayPeople: round1(peopleSum / days),
    };
  }

  /** 주별 / 월별: the same figures as a run of weeks or months, with the daily average. */
  function scheduleBucketTable(list) {
    const unit = state.schedUnit || 'week';
    const buckets = schedBuckets(unit);
    const dates = schedDates();
    const rows = buckets.map((key) => {
      const inB = list.filter((b) => bucketKey(b.date, unit) === key);
      const pd = perDate(inB, dates.filter((d) => bucketKey(d, unit) === key));
      const times = {}, days = {};
      for (const b of inB) {
        times[b.time] = (times[b.time] || 0) + 1;
        const d = WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7];
        days[d] = (days[d] || 0) + 1;
      }
      const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || ['', 0];
      return {
        key,
        label: unit === 'month' ? key.replace('-', '.') : weekLabel(key),
        sub: unit === 'month' ? '' : `${key.slice(5).replace('-', '.')}~${addDays(key, 6).slice(5).replace('-', '.')}`,
        count: inB.length, people: new Set(inB.map((b) => Sheets.personKey(b.name))).size,
        pd, topTime: top(times), topDay: top(days),
      };
    });
    const max = Math.max(1, ...rows.map((r) => r.count));
    const chip = (label, value) => `<button class="ghost${(state.schedUnit || 'week') === value ? ' on' : ''}" data-sched-unit="${value}" style="font-size:11px${(state.schedUnit || 'week') === value ? ';font-weight:600' : ''}">${label}</button>`;
    return `<div class="table-wrap" style="margin-bottom:16px"><table class="sched" style="min-width:680px"><thead><tr>
        <th style="width:120px">${unit === 'month' ? '달' : '주'} ${chip('주별', 'week')}${chip('월별', 'month')}</th>
        <th style="width:56px">일수</th><th>예약</th><th>인원</th>
        <th>일 평균 <span style="font-weight:400;color:var(--muted)">예약 · 인원</span></th>
        <th>최다 시간</th><th>최다 요일</th></tr></thead><tbody>
      ${rows.map((r) => `<tr>
        <td><strong>${esc(r.label)}</strong>${r.sub ? `<div style="font-size:11px;color:var(--muted)">${esc(r.sub)}</div>` : ''}</td>
        <td style="color:var(--muted);font-size:12px">${r.pd.days}일</td>
        <td style="background:rgba(31,42,107,${(0.05 + 0.45 * (r.count / max)).toFixed(3)})"><strong>${r.count}</strong>회</td>
        <td>${r.people}명</td>
        <td>${r.pd.dayBookings.toFixed(1)} <span style="color:var(--muted)">·</span> ${r.pd.dayPeople.toFixed(1)}</td>
        <td>${r.topTime[0] ? `${esc(r.topTime[0])} <span class="pill">${r.topTime[1]}</span>` : '—'}</td>
        <td>${r.topDay[0] ? `${esc(r.topDay[0])} <span class="pill">${r.topDay[1]}</span>` : '—'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="7">일 평균 = 그 ${unit === 'month' ? '달' : '주'}의 예약(인원) ÷ 그 ${unit === 'month' ? '달' : '주'}의 날 수 · 읽어온 달의 날짜만 셉니다</td></tr></tfoot></table></div>`;
  }

  /** 요일별: what a typical 월요일 looks like, in bookings and in people. */
  function scheduleDayTable(list) {
    const s = schedScope();
    const dayOf = (d) => WEEKDAYS[(new Date(d + 'T00:00:00').getDay() + 6) % 7];
    const known = schedMonths();
    const dates = []; // days of months that were actually read, so 일수 matches the averages
    for (let d = s.from; d <= s.to && dates.length < 800; d = addDays(d, 1)) if (!known.length || known.includes(d.slice(0, 7))) dates.push(d);
    const rows = WEEKDAYS.map((day) => {
      const at = list.filter((b) => dayOf(b.date) === day);
      const times = {};
      at.forEach((b) => { times[b.time] = (times[b.time] || 0) + 1; });
      const top = Object.entries(times).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || ['', 0];
      const mine = dates.filter((d) => dayOf(d) === day);
      return {
        day, days: mine.length, count: at.length,
        people: new Set(at.map((b) => Sheets.personKey(b.name))).size,
        pd: perDate(at, mine), // 하루 평균: that weekday's own dates, not every date
        week: avgOver(at, 'week'), month: avgOver(at, 'month'), topTime: top[0], topTimeN: top[1],
      };
    });
    const max = Math.max(1, ...rows.map((r) => r.count));
    return `<div class="table-wrap" style="margin-bottom:16px"><table class="sched" style="min-width:680px"><thead><tr>
        <th style="width:56px">요일</th><th style="width:56px">일수</th><th>예약</th><th>인원</th>
        <th>하루 평균 <span style="font-weight:400;color:var(--muted)">예약 · 인원</span></th>
        <th>주 평균 <span style="font-weight:400;color:var(--muted)">예약 · 인원</span></th>
        <th>월 평균 <span style="font-weight:400;color:var(--muted)">예약 · 인원</span></th>
        <th>최다 시간</th></tr></thead><tbody>
      ${rows.map((r) => `<tr>
        <td><strong>${esc(r.day)}</strong></td>
        <td style="color:var(--muted);font-size:12px">${r.days}일</td>
        <td style="background:rgba(31,42,107,${(0.05 + 0.45 * (r.count / max)).toFixed(3)})"><strong>${r.count}</strong>회</td>
        <td>${r.people}명</td>
        <td>${r.pd.dayBookings.toFixed(1)} <span style="color:var(--muted)">·</span> ${r.pd.dayPeople.toFixed(1)}</td>
        <td>${avgCell(r.week)}</td>
        <td>${avgCell(r.month)}</td>
        <td>${r.topTime ? `${esc(r.topTime)} <span class="pill">${r.topTimeN}</span>` : '—'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="8">주 ${schedBuckets('week').length}개 · 달 ${schedBuckets('month').length}개 기준 평균 · 인원은 그 주(달)에 온 사람 수를 주(달)마다 세어 평균 낸 값입니다</td></tr></tfoot></table></div>`;
  }

  const SCHEDTIME_COLUMNS = [
    { h: '시간', k: 'time', v: (r) => r.time, f: (r) => `<strong>${esc(r.time)}</strong>` },
    { h: '예약', k: 'count', v: (r) => r.count, f: (r) => `<strong>${r.count}</strong>회` },
    { h: '인원', k: 'people', v: (r) => r.people, f: (r) => `${r.people}명` },
    { h: '운영일', k: 'ranDays', v: (r) => r.pd.ranDays, f: (r) => `${r.pd.ranDays}일` },
    { h: '운영일 평균 (예약·인원)', k: 'ranAvg', v: (r) => r.pd.ranPeople, f: (r) => `${r.pd.ranBookings.toFixed(1)} <span style="color:var(--muted)">·</span> ${r.pd.ranPeople.toFixed(1)}` },
    { h: '일 평균 (예약·인원)', k: 'dayAvg', v: (r) => r.pd.dayPeople, f: (r) => `${r.pd.dayBookings.toFixed(2)} <span style="color:var(--muted)">·</span> ${r.pd.dayPeople.toFixed(2)}` },
    { h: '주 평균 (예약·인원)', k: 'weekAvg', v: (r) => r.week.people, f: (r) => avgCell(r.week) },
    { h: '월 평균 (예약·인원)', k: 'monthAvg', v: (r) => r.month.people, f: (r) => avgCell(r.month) },
    { h: '개인 · 단체', k: 'solo', v: (r) => r.solo, f: (r) => `${r.solo} · ${r.group}` },
    { h: '요일', k: 'topDay', v: (r) => r.topDayN, f: (r) => WEEKDAYS.map((d) => (r.days[d] ? `<span class="pill" style="font-size:10px" title="${esc(d)}요일 ${r.days[d]}회">${esc(d)}${r.days[d]}</span>` : '')).join(' ') || '—' },
    { h: '강사', k: 'coachList', v: (r) => r.coachList, f: (r) => esc(r.coachList) },
    { h: '멤버', k: 'members', v: (r) => r.people, f: (r) => r.memberCell },
  ];

  /** 시간별: which members book each slot, and how many of them. */
  function scheduleTimesTable() {
    const s = schedScope();
    loadSchedule(Array.from(new Set(s.months.filter(Boolean))));
    const ts = tbl('schedtime');
    const list = scopedBookings();
    const dates = schedDates();
    const times = Array.from(new Set(list.map((b) => b.time))).sort();

    let rows = times.map((time) => {
      const at = list.filter((b) => b.time === time);
      const days = {}, coaches = {}, byPerson = new Map();
      for (const b of at) {
        const d = WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7];
        days[d] = (days[d] || 0) + 1;
        coaches[b.coach] = (coaches[b.coach] || 0) + 1;
        const k = Sheets.personKey(b.name);
        const p = byPerson.get(k) || byPerson.set(k, { name: b.name, n: 0 }).get(k);
        p.n++;
        if (b.name.length < p.name.length) p.name = b.name; // the plainest spelling
      }
      const members = Array.from(byPerson.values()).sort((a, b) => b.n - a.n || collator.compare(a.name, b.name));
      const shown = members.slice(0, 8);
      const topDay = Object.entries(days).sort((a, b) => b[1] - a[1])[0] || ['', 0];
      return {
        id: 'time:' + time, time, count: at.length, people: byPerson.size,
        pd: perDate(at, dates), week: avgOver(at, 'week'), month: avgOver(at, 'month'),
        solo: at.filter((b) => !b.group).length, group: at.filter((b) => b.group).length,
        days, topDay: topDay[0], topDayN: topDay[1],
        coachList: Object.entries(coaches).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · '),
        members,
        memberCell: `<span title="${esc(members.map((m) => `${m.name} ${m.n}`).join(', '))}">${shown.map((m) => `${esc(m.name)}<span style="color:var(--muted)"> ${m.n}</span>`).join(' · ')}${members.length > shown.length ? ` <span class="pill">+${members.length - shown.length}</span>` : ''}</span>`,
      };
    });

    const col = SCHEDTIME_COLUMNS.find((c) => c.k === ts.sort.k) || SCHEDTIME_COLUMNS[0];
    rows = rows.slice().sort((a, b) => {
      const va = col.v(a), vb = col.v(b);
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va == null ? '' : va), String(vb == null ? '' : vb));
      return r * ts.sort.dir || collator.compare(a.time, b.time);
    });

    // 시간 × 요일: where the week actually fills up. Shaded by count, darkest = busiest.
    const max = Math.max(1, ...times.map((t) => Math.max(...WEEKDAYS.map((d) => list.filter((b) => b.time === t && WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7] === d).length))));
    const matrix = times.length ? `<div class="table-wrap" style="margin-bottom:16px"><table class="sched"><thead><tr><th style="width:56px">시간</th>${WEEKDAYS.map((d) => `<th style="text-align:center">${d}</th>`).join('')}<th style="text-align:center;width:64px">합계</th></tr></thead><tbody>${times.map((t) => {
      const cells = WEEKDAYS.map((d) => list.filter((b) => b.time === t && WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7] === d).length);
      const total = cells.reduce((a, b) => a + b, 0);
      return `<tr><td style="color:var(--muted);font-size:12px">${esc(t)}</td>${cells.map((n) => `<td style="text-align:center;font-size:12px;${n ? `background:rgba(31,42,107,${(0.06 + 0.5 * (n / max)).toFixed(3)})` : ''}">${n || ''}</td>`).join('')}<td style="text-align:center;font-weight:600">${total}</td></tr>`;
    }).join('')}</tbody></table></div>` : '';

    const total = list.length;
    const peak = rows.slice().sort((a, b) => b.count - a.count)[0];
    const note = `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">${esc(s.label)} · 시간대 ${times.length}개 · 예약 ${total}건${peak ? ` · 가장 붐비는 시간 <strong>${esc(peak.time)}</strong> (${peak.count}회 · ${peak.people}명)` : ''}. 요일별 평균 → 요일 × 시간 예약 수 → 시간대마다 누가 오는지 순서입니다. 인원은 같은 사람의 여러 표기를 하나로 센 수이고, 주·월 평균은 기간에 걸친 주(${schedBuckets('week').length}개)와 달(${schedBuckets('month').length}개)마다 세어 평균 낸 값입니다.</p>`;

    return note + scheduleBucketTable(list) + scheduleDayTable(list) + matrix + table(SCHEDTIME_COLUMNS, rows, () => {}, schedLoading ? '읽는 중…' : '이 기간에는 예약이 없습니다.', {
      tbl: 'schedtime', sort: ts.sort,
      footer: `시간대 ${rows.length}개 · 예약 ${total}건 · 연인원 ${rows.reduce((n, r) => n + r.people, 0)}명`,
    });
  }

  /**
   * A member's own calendar: every month of the range they booked in, the booked days
   * marked with the times. Opened by clicking a row of the 회원별 table.
   */
  function openBookingCalendar(row) {
    const mine = scopedBookings()
      .filter((b) => row.spellings.has(b.name) && row.coaches.has(b.coach))
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    const byDate = new Map();
    for (const b of mine) (byDate.get(b.date) || byDate.set(b.date, []).get(b.date)).push(b);

    const months = Array.from(new Set(mine.map((b) => b.date.slice(0, 7)))).sort();
    const times = {};
    mine.forEach((b) => { times[b.time] = (times[b.time] || 0) + 1; });
    const topTimes = Object.entries(times).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
    const t = today();

    const cal = (m) => {
      const first = `${m}-01`;
      const lead = (new Date(first + 'T00:00:00').getDay() + 6) % 7; // Monday-based
      const days = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
      const cells = [];
      for (let i = 0; i < lead; i++) cells.push('<div class="cal-cell empty"></div>');
      for (let d = 1; d <= days; d++) {
        const date = `${m}-${('0' + d).slice(-2)}`;
        const got = byDate.get(date) || [];
        cells.push(`<div class="cal-cell${got.length ? ' on' : ''}${date === t ? ' today' : ''}">
          <div class="cal-day">${d}</div>
          ${got.map((b) => `<div class="cal-time" title="${esc(b.coach)}${b.group ? ' · 단체' : ''}">${esc(b.time)}</div>`).join('')}</div>`);
      }
      const inMonth = mine.filter((b) => b.date.slice(0, 7) === m).length;
      return `<div class="cal-month"><h3>${Number(m.slice(5, 7))}월 <span class="pill">${inMonth}회</span></h3>
        <div class="cal-grid">${WEEKDAYS.map((d) => `<div class="cal-head">${d}</div>`).join('')}${cells.join('')}</div></div>`;
    };

    $('#cal-title').textContent = row.name;
    $('#cal-sum').innerHTML = `${esc(schedScope().label)} · 예약 <strong>${mine.length}회</strong> · 개인 ${mine.filter((b) => !b.group).length} · 단체 ${mine.filter((b) => b.group).length} · 강사 ${esc(row.coachList)}`
      + (topTimes.length ? `<br>자주 오는 시간: ${topTimes.map(([time, n]) => `${esc(time)} <span class="pill">${n}</span>`).join(' · ')}` : '')
      + (row.member ? '' : '<br><span style="color:var(--warn)">시트 회원 명단과 이름이 맞지 않습니다 (체험 · 대타 · 표기 차이).</span>');
    $('#cal-body').innerHTML = months.length ? months.map(cal).join('') : '<p class="empty">이 기간에는 예약이 없습니다.</p>';
    const memberBtn = $('#cal-member');
    memberBtn.hidden = !row.customerId;
    memberBtn.onclick = () => { $('#dlg-cal').close(); openDialog('customers', Store.get('customers', row.customerId)); };
    $('#dlg-cal').showModal();
  }

  /** 회원별: how often each name shows up, and when. */
  function schedulePeopleTable() {
    const s = schedScope();
    loadSchedule(Array.from(new Set(s.months.filter(Boolean))));
    const ts = tbl('sched');
    const mode = 'member'; // 사람 merge lives on in the CSV's 사람키 column; the tab is 시간별 now
    let rows = bookingRows(mode);
    const total = rows.reduce((n, r) => n + r.count, 0);
    const col = SCHED_COLUMNS.find((c) => c.k === ts.sort.k) || SCHED_COLUMNS[0];
    rows = rows.slice().sort((a, b) => {
      const va = col.v(a), vb = col.v(b);
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va == null ? '' : va), String(vb == null ? '' : vb));
      return r * ts.sort.dir || collator.compare(a.name, b.name);
    });
    const shown = rows.slice(0, ts.limit);
    const notMember = rows.filter((r) => !r.member).length;
    const note = `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">${esc(s.label)} · ${rows.length}${mode === 'person' ? '명' : '행'} · 예약 ${total}건${notMember ? ` · 시트 회원과 이름이 맞지 않는 ${notMember}${mode === 'person' ? '명' : '행'} (체험·대타·표기 차이)` : ''}. ${mode === 'person' ? '같은 사람의 여러 표기(Augustus1 · 김무건(단체))를 하나로 묶었습니다.' : '시트에 적힌 이름 그대로, 강사별로 한 줄입니다.'} 행을 누르면 그 회원의 예약 달력이 열립니다.</p>`;
    return note + table(SCHED_COLUMNS, shown, (id) => {
      const row = rows.find((r) => r.id === id);
      if (row) openBookingCalendar(row);
    }, schedLoading ? '읽는 중…' : '이 기간에는 예약이 없습니다.', {
      tbl: 'sched', sort: ts.sort,
      footer: `${pageFooter(ts, shown.length, rows.length, 'sched', mode === 'person' ? '명' : '행')} · 예약 ${total}건`,
    });
  }

  /** The week on screen: 7 days from Monday, every booked time as a row. */
  function scheduleWeekGrid() {
    const weekStart = state.weekStart || (state.weekStart = mondayOf(today()));
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekStart, i));
    const months = Array.from(new Set(days.map((d) => d.slice(0, 7))));
    loadSchedule(months); // not awaited: draws from the cache now, re-renders when it lands
    const t = today();

    const all = schedBookings();
    const week = all.filter((b) => b.date >= days[0] && b.date <= days[6] && (!state.schedCoach || b.coach === state.schedCoach));
    const times = Array.from(new Set(week.map((b) => b.time))).sort();
    const at = (date, time) => week.filter((b) => b.date === date && b.time === time);
    const perDay = days.map((d) => week.filter((b) => b.date === d).length);

    const head7 = days.map((d, i) => {
      const isToday = d === t;
      return `<th class="${isToday ? 'today' : ''}" style="text-align:center">
        <div style="font-size:12px;color:var(--muted)">${WEEKDAYS[i]}</div>
        <div${isToday ? ' style="font-weight:700"' : ''}>${d.slice(5).replace('-', '.')}</div>
        <div style="font-size:11px;color:var(--muted)">${perDay[i]}건</div></th>`;
    }).join('');

    const body = times.map((time) => `<tr>
      <td style="white-space:nowrap;color:var(--muted);font-size:12px">${esc(time)}</td>
      ${days.map((d) => {
        const cell = at(d, time);
        return `<td class="${d === t ? 'today' : ''}" style="vertical-align:top">${cell.map((b) => `<div style="font-size:12px;line-height:1.5">${esc(b.name)}${state.schedCoach ? '' : ` <span class="pill" style="font-size:10px">${esc(b.coach)}</span>`}</div>`).join('')}</td>`;
      }).join('')}</tr>`).join('');

    return times.length
      ? `<div class="table-wrap"><table class="sched"><thead><tr><th style="width:56px">시간</th>${head7}</tr></thead><tbody>${body}</tbody>
         <tfoot><tr><td colspan="8"><strong>${esc(weekLabel(weekStart))}</strong> · ${weekStart.replace(/-/g, '.')} ~ ${days[6].replace(/-/g, '.')} · 예약 <strong>${week.length}건</strong>${state.schedCoach ? ` · ${esc(state.schedCoach)}` : ''} · 개인 ${week.filter((b) => !b.group).length} · 단체 ${week.filter((b) => b.group).length}</td></tr></tfoot></table></div>`
      : `<p class="empty">${schedLoading ? '읽는 중…' : '이 주에는 예약이 없습니다.'}</p>`;
  }

  function schedulePanel() {
    const people = state.schedTab === 'people';
    const times = state.schedTab === 'times';
    const all = schedBookings();
    const coaches = Array.from(new Set(all.map((b) => b.coach))).sort();
    if (state.schedCoach && !coaches.includes(state.schedCoach)) state.schedCoach = '';
    const weekStart = state.weekStart || (state.weekStart = mondayOf(today()));
    const inWeek = all.filter((b) => b.date >= weekStart && b.date <= addDays(weekStart, 6)).length;

    const chip = (label, value, active, attr) => `<button class="ghost${active ? ' on' : ''}" ${attr}="${esc(value)}" style="font-size:12px${active ? ';font-weight:600' : ''}">${esc(label)}</button>`;
    const tabs = `${chip('주간', 'week', !people && !times, 'data-sched-tab')}${chip('회원별', 'people', people, 'data-sched-tab')}${chip('시간별', 'times', times, 'data-sched-tab')}`;
    const weekNav = `<button class="ghost" data-month="-1" title="한 달 前">«</button>
      <button class="ghost" data-week="-7" title="이전 주">←</button>
      <button class="ghost" data-week="today">오늘</button>
      <button class="ghost" data-week="7" title="다음 주">→</button>
      <button class="ghost" data-month="1" title="한 달 後">»</button>`;
    const ranges = `${chip('이번 주', 'week', state.schedRange === 'week', 'data-sched-range')}${chip('달', 'month', (state.schedRange || 'month') === 'month', 'data-sched-range')}${chip('전체', 'all', state.schedRange === 'all', 'data-sched-range')}`;
    const group = (html) => `<span class="btn-group">${html}</span>`;
    const nav = group(tabs) + group(weekNav) + (people || times ? group(ranges) : '')
      + group(`${chip(people || times ? '전체 강사' : `전체 ${inWeek}건`, '', !state.schedCoach, 'data-sched-coach')}
        ${coaches.map((c) => chip(c, c, state.schedCoach === c, 'data-sched-coach')).join('')}
        <button class="ghost${state.schedAll ? ' on' : ''}" id="btn-sched-all" style="font-size:12px${state.schedAll ? ';font-weight:600' : ''}" title="지난 해 장부와 그만둔 강사의 장부까지 읽습니다 — 장부를 더 여느라 그만큼 느립니다">이전 강사 · 작년${state.schedAll ? ' ✓' : ''}</button>`)
      + group(`${people || times ? '<button class="ghost" id="btn-sched-csv" title="위 표를 CSV로 내려받습니다">표 CSV</button><button class="ghost" id="btn-sched-csv-raw" title="이 기간의 예약을 한 줄에 하나씩 CSV로 내려받습니다">예약 원본 CSV</button>' : ''}
        <button class="ghost" id="btn-sched-refresh" ${schedLoading ? 'disabled' : ''} title="이번 화면의 달을 시트에서 다시 읽습니다 (약 1분)">${schedLoading ? '읽는 중…' : '새로고침'}</button>`);

    const status = schedError
      ? `<p style="margin:-6px 0 12px;font-size:12px;color:var(--warn)">스케줄을 읽지 못했습니다: ${esc(schedError)}</p>`
      : schedLoading
        ? `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">${esc(schedLoading)} 스케줄을 시트에서 읽는 중입니다 — 두 강사의 장부를 여느라 1분 가까이 걸립니다.</p>`
        : schedCache
          ? `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">코치 스케줄 시트(${esc(schedMonths().join(', '))} · <code>N월S</code> 탭) · 마지막 읽기 ${esc(localStamp(schedCache.at))} · 예약 ${schedBookings().length}건${schedBooksRead()} · 시트가 원본입니다 — 앱에서는 수정하지 않습니다.${(schedCache.missing || []).length ? `<br><span style="color:var(--warn)">⚠ 시간이 모자라 못 읽은 장부: ${esc((schedCache.missing || []).map((m) => `${m.coach} ${m.month}`).join(', '))} — 새로고침을 한 번 더 누르면 이어서 읽습니다.</span>` : ''}</p>`
          : '<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">아직 읽은 스케줄이 없습니다. 시트에서 읽어오는 중이거나, Google Sheet 소스가 필요합니다.</p>';

    return head('스케줄', nav) + status + (people ? schedulePeopleTable() : times ? scheduleTimesTable() : scheduleWeekGrid());
  }

  /** 표 CSV: whichever table is on screen — 시간별 or 회원별. */
  function downloadScheduleCSV() {
    if (state.schedTab === 'times') return downloadScheduleTimesCSV();
    const mode = 'member'; // 사람 merge lives on in the CSV's 사람키 column; the tab is 시간별 now
    const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ['이름', '사람키', '표기', '강사', '예약', '주당', '개인', '단체', '주요 요일', '주요 요일 횟수', '주요 시간', '주요 시간 횟수', '오전', '낮', '저녁', '첫 예약', '마지막 예약', '시트 회원'];
    const lines = [head.join(',')].concat(bookingRows(mode).sort((a, b) => b.count - a.count).map((r) => [
      r.name, r.person, r.spellingList, r.coachList, r.count, r.perWeek, r.solo, r.group,
      r.topDay, r.topDayN, r.topTime, r.topTimeN, r.morning, r.day, r.evening, r.first, r.last, r.member ? 'Y' : 'N',
    ].map(cell).join(',')));
    download(`wellperion-스케줄-${mode === 'person' ? '사람별' : '회원별'}-${today()}.csv`, '﻿' + lines.join('\n'), 'text/csv');
  }

  /** 시간별 CSV: one line per time slot — the headcount, the weekday split and who comes. */
  function downloadScheduleTimesCSV() {
    const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const list = scopedBookings();
    const times = Array.from(new Set(list.map((b) => b.time))).sort();
    const head = ['구분', '시간', '주차', '예약', '인원', '일수', '일 평균 예약', '일 평균 인원', '주 평균 예약', '주 평균 인원', '월 평균 예약', '월 평균 인원', '개인', '단체'].concat(WEEKDAYS).concat(['강사', '멤버']);
    const dayOf = (d) => WEEKDAYS[(new Date(d + 'T00:00:00').getDay() + 6) % 7];
    const dates = schedDates();
    // Each week and each month as its own row, so the weekly/monthly view survives the export.
    const bucketLines = ['week', 'month'].map((unit) => schedBuckets(unit).map((key) => {
      const inB = list.filter((b) => bucketKey(b.date, unit) === key);
      const mine = dates.filter((d) => bucketKey(d, unit) === key);
      const pd = perDate(inB, mine);
      return [unit === 'month' ? '달' : '주', unit === 'month' ? key : `${key}~${addDays(key, 6)}`,
        unit === 'month' ? '' : weekLabel(key),
        inB.length, new Set(inB.map((b) => Sheets.personKey(b.name))).size, pd.days,
        pd.dayBookings, pd.dayPeople, '', '', '', '',
        inB.filter((b) => !b.group).length, inB.filter((b) => b.group).length]
        .concat(WEEKDAYS.map((d) => inB.filter((b) => dayOf(b.date) === d).length))
        .concat(['', '']).map(cell).join(',');
    })).flat();
    // The weekday block first, then one row per time slot — same columns, so it pivots as one table.
    const dayLines = WEEKDAYS.map((day) => {
      const at = list.filter((b) => dayOf(b.date) === day);
      const wk = avgOver(at, 'week'), mo = avgOver(at, 'month');
      const times2 = {};
      at.forEach((b) => { times2[b.time] = (times2[b.time] || 0) + 1; });
      const top = Object.entries(times2).sort((a, b) => b[1] - a[1])[0] || ['', 0];
      const pd = perDate(at, dates.filter((d) => dayOf(d) === day));
      return ['요일', day, '', at.length, new Set(at.map((b) => Sheets.personKey(b.name))).size,
        pd.days, pd.dayBookings, pd.dayPeople, wk.bookings, wk.people, mo.bookings, mo.people,
        at.filter((b) => !b.group).length, at.filter((b) => b.group).length]
        .concat(WEEKDAYS.map((d) => (d === day ? at.length : 0)))
        .concat(['', top[0] ? `최다 시간 ${top[0]} ${top[1]}회` : '']).map(cell).join(',');
    });
    const lines = [head.join(',')].concat(bucketLines).concat(dayLines).concat(times.map((time) => {
      const at = list.filter((b) => b.time === time);
      const wk = avgOver(at, 'week'), mo = avgOver(at, 'month');
      const byPerson = new Map();
      for (const b of at) {
        const k = Sheets.personKey(b.name);
        const p = byPerson.get(k) || byPerson.set(k, { name: b.name, n: 0 }).get(k);
        p.n++;
        if (b.name.length < p.name.length) p.name = b.name;
      }
      const coaches = {};
      at.forEach((b) => { coaches[b.coach] = (coaches[b.coach] || 0) + 1; });
      const pd = perDate(at, dates);
      return ['시간', time, '', at.length, byPerson.size, pd.ranDays, pd.ranBookings, pd.ranPeople,
        wk.bookings, wk.people, mo.bookings, mo.people,
        at.filter((b) => !b.group).length, at.filter((b) => b.group).length]
        .concat(WEEKDAYS.map((d) => at.filter((b) => dayOf(b.date) === d).length))
        .concat([
          Object.entries(coaches).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · '),
          Array.from(byPerson.values()).sort((a, b) => b.n - a.n).map((m) => `${m.name} ${m.n}`).join(', '),
        ]).map(cell).join(',');
    }));
    const s = schedScope();
    download(`wellperion-시간별-${s.from}_${s.to}.csv`, '﻿' + lines.join('\n'), 'text/csv');
  }

  /** 예약 원본 CSV: one line per booked slot, for a spreadsheet or a pivot table. */
  function downloadScheduleRawCSV() {
    const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [['날짜', '요일', '시간', '회원명', '사람키', '강사', '레슨구분'].join(',')].concat(
      scopedBookings().slice().sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.name.localeCompare(b.name)).map((b) => [
        b.date, WEEKDAYS[(new Date(b.date + 'T00:00:00').getDay() + 6) % 7], b.time, b.name,
        Sheets.personKey(b.name), b.coach, b.group ? '단체레슨' : '개인레슨',
      ].map(cell).join(',')));
    download(`wellperion-예약-${schedScope().from}_${schedScope().to}.csv`, '﻿' + lines.join('\n'), 'text/csv');
  }

  /** " · 장부 4권: 이상훈, 박상현, 최수진, 이우성" — what the last read actually covered. */
  function schedBooksRead() {
    const read = (schedCache && schedCache.coaches || []).filter((c) => !c.missing && !c.error);
    const names = Array.from(new Set(read.map((c) => c.coach)));
    if (!names.length) return '';
    return ` · 장부 ${read.length}권 (${esc(names.join(', '))})`;
  }

  /** Today's lessons, for the Dashboard. Cache only — the page load does not fetch. */
  function todaysBookings() {
    const t = today();
    return schedBookings().filter((b) => b.date === t).sort((a, b) => a.time.localeCompare(b.time));
  }

  const views = {
    revenue() {
      let fc = '';
      try { fc = forecastPanel(); } catch (err) { console.error(err); fc = `<div class="panel"><p class="empty">매출 예측을 계산하지 못했습니다: ${esc(err.message || err)}</p></div>`; }
      return head('Revenue') + fc + revenuePanel() + revenueYoyPanel();
    },
    schedule() {
      return schedulePanel();
    },
    dashboard() {
      const cs = Store.list('customers'), ev = Store.list('events'), cp = Store.list('campaigns'), calls = Store.list('calls');
      const t = today();
      const in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
      const upcoming = ev.filter((e) => e.date >= t && e.status !== 'cancelled' && e.status !== 'done').sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
      const due = cs.filter((c) => c.nextFollowUp && c.nextFollowUp <= in30 && c.status !== 'opted-out').sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp)).slice(0, 8);
      const callsThisMonth = calls.filter((c) => c.date && c.date.slice(0, 7) === t.slice(0, 7));
      const booked = callsThisMonth.filter((c) => c.outcome === 'booked').length;
      const card = (n, l) => `<div class="card"><div class="num">${n}</div><div class="label">${l}</div></div>`;
      // Members whose 잔여 세션 has reached 0 (or below): the 재등록 call list. A person who
      // re-upped shows up as a second row ("김민준1") with sessions left AND a 등록일자. They stay
      // on the list, marked 재등록 with that row's 등록일자 and 등록회수, below the people still to
      // call (owner's request). A numbered row WITHOUT 등록일자 is not a re-registration yet
      // (owner, 2026-10-06: the package row is prepared before they actually re-register), so
      // the person stays on 재등록 안 한 회원. One dated before the finished registration is an
      // older package, not a re-up.
      // Same person = same name ignoring digits/brackets, unless both rows carry different phones.
      const synced = cs.filter((c) => c.sheetSyncedAt && typeof c.sessionsLeft === 'number');
      const digits = (c) => String(c.phone || '').replace(/\D+/g, '').slice(-9);
      const samePerson = (a, b) => Sheets.personKey(labelOf('customers', a)) === Sheets.personKey(labelOf('customers', b))
        && !(digits(a).length >= 7 && digits(b).length >= 7 && digits(a) !== digits(b));
      // 단체 and 개인레슨 are separate packages (owner, 2026-10-06): a 단체 re-up does not count
      // for a finished 개인 package, or the other way round.
      const lessonOf = (c) => c.lessonType || Sheets.lessonTypeOf(c);
      const sameLesson = (a, b) => samePerson(a, b) && lessonOf(a) === lessonOf(b);
      const active = synced.filter((c) => c.sessionsLeft > 0 && c.joined);
      // The newest re-registration of the person behind a finished row, or null.
      const reupOf = (c) => active
        .filter((a) => a !== c && sameLesson(a, c) && (!c.joined || a.joined >= c.joined))
        .sort((a, b) => b.joined.localeCompare(a.joined))[0] || null;
      const byCoach = (a, b) => (a.coach || '').localeCompare(b.coach || '', 'ko') || (a.validUntil || '').localeCompare(b.validUntil || '') || labelOf('customers', a).localeCompare(labelOf('customers', b), 'ko');
      // A roster row with no 등록일자 has not been paid for yet (owner, 2026-10-12), so that member
      // is on the list too, as not yet re-registered — unless their finished row is already listed.
      const finished = synced.filter((c) => c.sessionsLeft <= 0);
      const unpaid = synced.filter((c) => c.sessionsLeft > 0 && !c.joined && !finished.some((f) => sameLesson(f, c)));
      const out = finished.map((c) => ({ c, reup: reupOf(c) })).concat(unpaid.map((c) => ({ c, reup: null })))
        .sort((x, y) => Number(!!x.reup) - Number(!!y.reup) || byCoach(x.c, y.c));
      const reupped = out.filter((o) => o.reup).length;
      const reupTab = state.reupTab === 'done' ? 'done' : 'pending'; // 재등록 안 한 회원 / 재등록 한 회원
      const shown = out.filter((o) => (reupTab === 'done') === !!o.reup);
      const expiring = synced.filter(expiringSoon).sort((a, b) => a.validUntil.localeCompare(b.validUntil) || byCoach(a, b));
      const reupNote = (r) => `<span class="pill ok">재등록 ${r.joined ? fmtDate(r.joined) : '(등록일자 미입력)'} · ${typeof r.sessionsTotal === 'number' ? `${r.sessionsTotal}회` : '회수 미기재'}</span>`;
      return head('Dashboard') + `
        <div class="cards">
          ${card(cs.filter((c) => c.status === 'active').length, 'Active members')}
          ${card(schedCache ? todaysBookings().length : '—', '오늘 수업')}
          ${card(cs.filter((c) => isLead(c) && leadStatusOf(c) === 'in contact').length, 'Open inquiries')}
          ${card(cp.filter((c) => c.status === 'live').length, 'Live campaigns')}
          ${card(callsThisMonth.length, 'Calls this month')}
          ${card(callsThisMonth.length ? Math.round(100 * booked / callsThisMonth.length) + '%' : '—', 'Call → booking rate')}
          ${card(upcoming.length, 'Upcoming events')}
        </div>
        ${trendPanel(cs.filter((c) => !isLead(c) && !isClub(c)))}
        ${mixPanel()}
        ${yoyPanel()}
        <div class="two-col">
          <div class="panel"><h2>오늘 수업 ${schedCache ? `<span class="pill">${todaysBookings().length}건</span>` : ''}</h2>${schedCache
            ? (todaysBookings().length
              ? `<ul>${todaysBookings().map((b) => `<li><strong>${esc(b.time)}</strong> — ${esc(b.name)} <span class="pill">${esc(b.coach)}</span></li>`).join('')}</ul><p style="margin:10px 0 0"><button class="ghost" data-goto="schedule" style="font-size:12px">스케줄 탭에서 이번 주 보기</button></p>`
              : '<p class="empty">오늘은 예약된 수업이 없습니다.</p>')
            : '<p class="empty">스케줄 탭을 한 번 열면 코치 시트에서 이번 달 예약을 읽어옵니다.</p>'}</div>
          <div class="panel"><h2>Upcoming events</h2>${upcoming.length ? `<ul>${upcoming.map((e) => `<li><strong>${fmtDate(e.date)}</strong> — ${esc(e.name)} ${pill(e.status)} <span class="pill">${e.registered || 0}/${e.capacity || '∞'}</span></li>`).join('')}</ul>` : '<p class="empty">No upcoming events. Add one under Events.</p>'}</div>
          <div class="panel"><h2>잔여 세션 0 — 재등록 대상</h2>${out.length ? `<div class="chips" style="margin:0 0 10px"><button class="chip ${reupTab === 'pending' ? 'on' : ''}" data-reup-tab="pending"><span class="n">${out.length - reupped}</span> 재등록 안 한 회원</button><button class="chip ${reupTab === 'done' ? 'on' : ''}" data-reup-tab="done"><span class="n">${reupped}</span> 재등록 한 회원</button></div>${shown.length ? `<ul>${shown.map(({ c, reup }) => `<li><strong>${esc(labelOf('customers', c))}</strong> — ${esc(c.coach) || '—'} · ${esc(c.segmentLabel || c.segment || '')}${c.validUntil ? ` · 유효기간 ${fmtDate(c.validUntil)}` : ''}${c.phone || c.guardianPhone ? ` · ${esc(c.phone || c.guardianPhone)}` : ''}${reup ? ` ${reupNote(reup)}` : ''}${c.sessionsLeft > 0 && !c.joined ? ' <span class="pill warn">등록일자 없음 (미결제)</span>' : ''}</li>`).join('')}</ul>` : `<p class="empty">${reupTab === 'done' ? '아직 재등록한 회원이 없습니다.' : '모두 재등록했습니다.'}</p>`}<p style="margin:10px 0 0"><button class="ghost" id="btn-out-customers" style="font-size:12px">Customers 탭에서 필터로 보기</button></p>` : '<p class="empty">잔여 세션이 0인 회원이 없습니다. (Sync 후 갱신됩니다)</p>'}</div>
          <div class="panel"><h2>유효기간 임박 — ${EXPIRY_DAYS}일 이내 <span class="pill warn">${expiring.length}명</span></h2>${expiring.length ? `<ul>${expiring.map((c) => { const d = daysUntil(c.validUntil); return `<li><strong>${esc(labelOf('customers', c))}</strong> — <span class="pill ${d <= 3 ? 'bad' : 'warn'}">${d === 0 ? '오늘 만료' : d + '일 남음'}</span> 유효기간 ${fmtDate(c.validUntil)} · 잔여 ${esc(c.sessionsLeft)}회 · ${esc(c.coach) || '—'}${c.phone || c.guardianPhone ? ` · ${esc(c.phone || c.guardianPhone)}` : ''}</li>`; }).join('')}</ul><p style="margin:10px 0 0"><button class="ghost" id="btn-expiring-customers" style="font-size:12px">Customers 탭에서 필터로 보기</button> <button class="ghost" id="btn-expiry-mail" style="font-size:12px" title="이 목록을 h00nster15@gmail.com 으로 지금 보냅니다 (매일 아침 새 회원이 들어오면 자동 발송)">메일 보내기</button></p>` : `<p class="empty">${EXPIRY_DAYS}일 안에 유효기간이 끝나는 회원 (잔여 세션 있음) 이 없습니다.</p>`}</div>
          <div class="panel"><h2>Follow-ups due (next 30 days)</h2>${due.length ? `<ul>${due.map((c) => `<li><strong>${fmtDate(c.nextFollowUp)}</strong> — ${esc(labelOf('customers', c))} ${pill(c.status)}</li>`).join('')}</ul>` : '<p class="empty">Nothing due. Set “Next follow-up” on a customer or log a callback.</p>'}</div>
        </div>`;
    },

    customers() {
      if (state.rosterMonth) return rosterMonthView();
      loadMemberHistory(); // fills the 월 선택 list
      const ts = tbl('members');
      const q = state.q.toLowerCase();
      const all = Store.list('customers').filter((c) => !isLead(c) && !isClub(c)); // inquiries and club DB live under Campaigns & Calls
      let rows = all.filter((c) => !q || JSON.stringify(c).toLowerCase().includes(q));
      if (state.filter) rows = rows.filter((c) => c.segment === state.filter);
      const sheet = Store.settings().sheet;
      const visible = sheet.columns || DEFAULT_COLUMNS;
      const cols = CUSTOMER_COLUMNS.filter((c) => visible.includes(c.k));
      rows = applyFilters(rows, ts);
      rows = sortRows(rows, cols, ts);
      const nf = activeFilters(ts);
      const extra = `${monthSelect()}<input type="search" id="q" placeholder="Search…" value="${esc(state.q)}">
        <select id="filter"><option value="">All segments</option>${SEGMENTS.map((s) => `<option ${s === state.filter ? 'selected' : ''}>${s}</option>`).join('')}</select>
        ${nf ? `<button class="ghost" id="btn-clear-filters" data-tbl="members" title="Clear the column filters">필터 해제 (${nf})</button>` : ''}
        <button class="ghost" id="btn-sheet" title="Configure the Google Sheet source">Google Sheet</button>
        <button class="ghost" id="btn-sync" title="Pull customers from the Google Sheet(s)" ${(sheet.sources || []).some((x) => x.url) ? '' : 'disabled'}>Sync</button>
        <button class="ghost" id="btn-smslog" title="Texts sent automatically by the Apps Script when 잔여 세션 reaches 0 (see apps-script/Sms.gs)" ${(sheet.sources || []).some((x) => /script.google.com/.test(x.url || '')) ? '' : 'disabled'}>문자 기록</button>
        <button class="ghost" id="btn-csv">Export CSV</button>
        <button class="primary" id="btn-new">+ Member</button>`;
      const r = sheet.lastResult;
      const fromSheet = all.filter((c) => c.sheetSyncedAt).length;
      const syncLine = sheet.lastSync
        ? `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">Google Sheet${(r.sheets || []).length > 1 ? 's' : ''}: last synced ${esc(sheet.lastSync.replace('T', ' ').slice(0, 16))} — ${r.rows} rows read, ${r.unique} unique (${r.collapsed} duplicate rows merged), ${r.added} added, ${r.updated} updated${r.merged ? `, ${r.merged} same-person records merged` : ''}${r.removed ? `, ${r.removed} removed (no longer in the sheet)` : ''}${r.keptRemoved ? `, ${r.keptRemoved} kept although gone from the sheet (call logs exist)` : ''}. ${fromSheet} customers come from the sheet${(r.sheets || []).length > 1 ? 's' : ''}.${(r.sheets || []).length > 1 ? ' (' + r.sheets.map((x) => `${esc(x.name)}: ${x.rows} rows`).join(', ') + ')' : ''}${(r.warnings || []).length ? `<br><span style="color:var(--warn)">⚠ ${r.warnings.map(esc).join(' · ')}</span>` : ''}</p>`
        : (sheet.sources || []).some((x) => x.url) ? '' : `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">Connect your Google Sheet with the <strong>Google Sheet</strong> button to pull customers in (read-only, duplicates merged).</p>`;
      const countLine = all.length ? `<p style="margin:-6px 0 12px;font-size:12px;color:var(--muted)">${rows.length} / ${all.length}행 표시 (${persons(rows)}명) — 열 제목을 클릭하면 오름차순/내림차순 정렬, 제목 아래 칸으로 열별 필터.</p>` : '';
      const shown = rows.slice(0, ts.limit);
      return head('Members', extra) + syncLine + (all.length ? customerStats(all) : '') + countLine + table(cols, shown, (id) => openDialog('customers', Store.get('customers', id)), all.length ? '조건에 맞는 회원이 없습니다.' : 'No members yet. Sync from your Google Sheet, add one, or Import a JSON export.', { tbl: 'members', sort: ts.sort, filterRow: filterRow(cols, all, ts), footer: `${pageFooter(ts, shown.length, rows.length, 'members', '행')} · ${persons(rows)}명${rows.length !== all.length ? ` (전체 ${all.length}행 · ${persons(all)}명 중 필터 적용)` : ''}` });
    },

    campaigns() {
      const cps = Store.list('campaigns').slice().sort((a, b) => (b.start || '').localeCompare(a.start || ''));
      const calls = Store.list('calls').slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const bookedFor = (id) => calls.filter((c) => c.campaignId === id && c.outcome === 'booked').length;
      const callsFor = (id) => calls.filter((c) => c.campaignId === id).length;
      const cCols = [
        { h: 'Campaign', f: (c) => `<strong>${esc(c.name)}</strong>` },
        { h: 'Status', f: (c) => pill(c.status) },
        { h: 'Dates', f: (c) => `${fmtDate(c.start)} → ${fmtDate(c.end)}` },
        { h: 'Channels', f: (c) => esc(c.channels) || '—' },
        { h: 'Calls', f: (c) => callsFor(c.id) },
        { h: 'Booked / target', f: (c) => `${bookedFor(c.id)} / ${c.target ?? '—'}` },
        { h: 'Goal', f: (c) => esc(c.goal), wrap: true },
      ];
      const kCols = [
        { h: 'Date', f: (c) => fmtDate(c.date) },
        { h: 'Customer', f: (c) => esc(nameOf('customers', c.customerId)) },
        { h: 'Campaign', f: (c) => esc(nameOf('campaigns', c.campaignId)) },
        { h: 'Caller', f: (c) => esc(c.caller) || '—' },
        { h: 'Outcome', f: (c) => pill(c.outcome) },
        { h: 'Callback', f: (c) => fmtDate(c.callbackDate) },
        { h: 'Notes', f: (c) => esc(c.notes), wrap: true },
      ];
      const noCustomers = !Store.list('customers').length;
      // 문의 (leads): inquiries synced from the 문의-주니어 / 문의-시니어 tabs.
      const ts = tbl('leads');
      const leadsAll = Store.list('customers').filter(inquired);
      const lcols = LEAD_COLUMNS.map((k) => CUSTOMER_COLUMNS.find((c) => c.k === k)).filter(Boolean); // in LEAD_COLUMNS order
      let leads = leadsAll;
      leads = applyFilters(leads, ts);
      leads = sortRows(leads, lcols, ts);
      const nf = activeFilters(ts);
      const tally = (fn) => { const m = new Map(); for (const c of leadsAll) { const v = fn(c) || ''; if (v) m.set(v, (m.get(v) || 0) + 1); } return Array.from(m.entries()).sort((a, b) => b[1] - a[1]); };
      const lchip = (label, n, k, v) => `<button class="chip ${ts.colFilters[k] === v ? 'on' : ''}" data-chip-k="${esc(k)}" data-chip-v="${esc(v)}" data-chip-t="leads"><span class="n">${n}</span> ${esc(label)}</button>`;
      const overdue = leadsAll.filter((c) => c.nextFollowUp && c.nextFollowUp <= today()).length;
      const leadStats = leadsAll.length ? `<div class="stats">
          <div class="stat-group total"><div class="stat-title">문의 · Inquiries</div><div class="big">${leadsAll.length}<span class="sub">건</span></div>${overdue ? `<span class="chip warn" style="cursor:default"><span class="n">${overdue}</span> 연락 예정일 지남</span>` : ''}</div>
          <div class="stat-group"><div class="stat-title">구분</div><div class="chips">${tally((c) => c.segmentLabel).map(([v, n]) => lchip(v, n, 'segment', v)).join('')}</div></div>
          <div class="stat-group"><div class="stat-title">Status</div><div class="chips">${tally(leadStatusOf).map(([v, n]) => lchip(v, n, 'leadStatus', v)).join('')}</div></div>
          <div class="stat-group"><div class="stat-title">담당</div><div class="chips">${tally((c) => c.coach).map(([v, n]) => lchip(v, n, 'coach', v)).join('')}</div></div>
        </div>` : '';
      const canSync = (Store.settings().sheet.sources || []).some((x) => x.url);
      leadPhones = phoneList(leads);
      const leadsBlock = head('문의 · Inquiries', `${nf ? `<button class="ghost" id="btn-clear-lead-filters" data-tbl="leads">필터 해제 (${nf})</button>` : ''}<button class="ghost" id="btn-copy-phones" title="지금 보이는 문의(필터 적용)의 전화번호를 한 줄에 하나씩 복사합니다. 중복과 수신거부(opted-out)는 뺍니다." ${leadPhones.length ? '' : 'disabled'}>전화번호 복사 (${leadPhones.length})</button><span style="font-size:12px;color:var(--muted)">문의-주니어 / 문의-시니어 시트 · 행 클릭 = 상세 · 통화는 아래 Call log에 기록</span><button class="ghost" id="btn-import-inquiries" title="웰페리온 문의 DB 시트 → 문의-주니어/시니어 탭 재생성 후 Sync (Apps Script buildInquiryTabs)" ${canSync ? '' : 'disabled'}>문의 DB 가져오기</button><button class="ghost" id="btn-sync-leads" title="Pull members and inquiries from the Google Sheets" ${canSync ? '' : 'disabled'}>Sync</button>`)
        + leadStats
        + conversionReport(leads)
        + table(lcols, leads.slice(0, ts.limit), (id) => openDialog('customers', Store.get('customers', id)), leadsAll.length ? '조건에 맞는 문의가 없습니다.' : '아직 문의 데이터가 없습니다. 문의 DB 가져오기 또는 Members → Google Sheet에서 문의 시트를 추가하고 Sync 하세요.', { tbl: 'leads', sort: ts.sort, filterRow: filterRow(lcols, leadsAll, ts), footer: `${pageFooter(ts, Math.min(ts.limit, leads.length), leads.length, 'leads', '건')}${leads.length !== leadsAll.length ? ` (전체 ${leadsAll.length}건 중 필터 적용)` : ''}` });
      // 웰페리온 회원 DB: every club member (all sports); the ones with a 스쿼시 담당자 are the squash lead pool.
      const cts = tbl('club');
      const clubAll = Store.list('customers').filter((c) => c.clubSyncedAt);
      const ccols = CLUB_COLUMNS.map((k) => CUSTOMER_COLUMNS.find((c) => c.k === k)).filter(Boolean);
      let club = applyFilters(clubAll, cts); club = sortRows(club, ccols, cts);
      const cnf = activeFilters(cts);
      const ctally = (fn) => { const m = new Map(); for (const c of clubAll) { const v = fn(c) || ''; if (v) m.set(v, (m.get(v) || 0) + 1); } return Array.from(m.entries()).sort((a, b) => b[1] - a[1]); };
      const cchip = (label, n, k, v) => `<button class="chip ${cts.colFilters[k] === v || (k === 'clubDaysLeft' && cts.colFilters[k] && cts.colFilters[k][v === 'valid' ? 'min' : 'max'] !== undefined && cts.colFilters[k][v === 'valid' ? 'min' : 'max'] !== '') ? 'on' : ''}" data-chip-k="${esc(k)}" data-chip-v="${esc(v)}" data-chip-t="club"><span class="n">${n}</span> ${esc(label)}</button>`;
      const valid = clubAll.filter((c) => typeof c.clubDaysLeft === 'number' && c.clubDaysLeft >= 0).length, expired = clubAll.filter((c) => typeof c.clubDaysLeft === 'number' && c.clubDaysLeft < 0).length;
      const clubStats = clubAll.length ? `<div class="stats">
          <div class="stat-group total"><div class="stat-title">웰페리온 회원 DB</div><div class="big">${clubAll.length}<span class="sub">명</span></div></div>
          <div class="stat-group"><div class="stat-title">스쿼시 담당자</div><div class="chips">${ctally((c) => c.squashCoach).map(([v, n]) => cchip(v, n, 'squashCoach', v)).join('')}<button class="chip ${cts.colFilters.squashCoach === '(없음)' ? 'on' : ''}" data-chip-k="squashCoach" data-chip-v="(없음)" data-chip-t="club"><span class="n">${clubAll.filter((c) => !c.squashCoach).length}</span> 미접촉</button></div></div>
          <div class="stat-group"><div class="stat-title">회원권 상태</div><div class="chips">${cchip('유효', valid, 'clubDaysLeft', 'valid')}${cchip('만료', expired, 'clubDaysLeft', 'expired')}</div></div>
          <div class="stat-group"><div class="stat-title">회원 구분</div><div class="chips">${ctally((c) => c.clubType).slice(0, 6).map(([v, n]) => cchip(v, n, 'clubType', v)).join('')}</div></div>
        </div>` : '';
      // Notes typed into the generic Notes field of club members (before the 스쿼시 접촉
      // block existed) live only in this browser: offer to move them into the sheet.
      const clubNotesPending = clubAll.filter((c) => clubNoteToMove(c).length);
      const clubBlock = head('웰페리온 회원 DB · Club members', `${cnf ? `<button class="ghost" id="btn-clear-club-filters">필터 해제 (${cnf})</button>` : ''}<span style="font-size:12px;color:var(--muted)">웰페리온 멤버십 DB 시트 (read-only) · 스쿼시 담당자가 있는 회원 = 스쿼시 리드 풀 · 행 클릭 = 스쿼시 접촉 기록</span>${clubNotesPending.length ? `<button class="ghost" id="btn-move-club-notes" title="회원 DB의 비고 내용과 이 브라우저에만 저장된 Notes 메모를 스쿼시 Contact 기록으로 복사하고 시트 '스쿼시 접촉' 탭에 기록합니다">비고·메모 ${clubNotesPending.length}건 → 스쿼시 Contact</button>` : ''}`)
        + clubStats
        + table(ccols, club.slice(0, cts.limit), (id) => openDialog('customers', Store.get('customers', id)), clubAll.length ? '조건에 맞는 회원이 없습니다.' : '아직 회원 DB가 연결되지 않았습니다. Members → Google Sheet → 시트 종류 "웰페리온 회원 DB"로 추가 후 Sync.', { tbl: 'club', sort: cts.sort, filterRow: filterRow(ccols, clubAll, cts), footer: `${pageFooter(cts, Math.min(cts.limit, club.length), club.length, 'club', '명')}${club.length !== clubAll.length ? ` (전체 ${clubAll.length}명 중 필터 적용)` : ''}` });
      return head('Outreach', `<span style="font-size:12px;color:var(--muted)">문의 · 웰페리온 회원 DB · 캠페인 · 통화 기록</span>`)
        + leadsBlock
        + `<div style="height:24px"></div>`
        + clubBlock
        + `<div style="height:24px"></div>`
        + head('Campaigns', `<button class="primary" id="btn-new">+ Campaign</button>`)
        + table(cCols, cps, (id) => openDialog('campaigns', Store.get('campaigns', id)), 'No campaigns yet.')
        + `<div style="height:24px"></div>`
        + head('Call log', `<button class="primary" id="btn-new-call" ${noCustomers ? 'disabled title="Add a customer first"' : ''}>+ Log call</button>`)
        + table(kCols, calls.slice(0, tbl('calls').limit), (id) => openDialog('calls', Store.get('calls', id)), 'No calls logged yet.', { tbl: 'calls', footer: calls.length > tbl('calls').initial ? pageFooter(tbl('calls'), Math.min(tbl('calls').limit, calls.length), calls.length, 'calls', '건') : '' });
    },

    events() {
      const rows = Store.list('events').slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      const cols = [
        { h: 'Date', f: (e) => `<strong>${fmtDate(e.date)}</strong> ${esc(e.time || '')}` },
        { h: 'Event', f: (e) => `<strong>${esc(e.name)}</strong>` },
        { h: 'Type', f: (e) => pill(e.type) },
        { h: 'Status', f: (e) => pill(e.status) },
        { h: 'Venue', f: (e) => esc(e.venue) || '—' },
        { h: 'Registered', f: (e) => `${e.registered || 0} / ${e.capacity ?? '—'}` },
        { h: 'Owner', f: (e) => esc(e.owner) || '—' },
        { h: 'Campaign', f: (e) => esc(nameOf('campaigns', e.campaignId)) },
      ];
      return head('Events', `<button class="primary" id="btn-new">+ Event</button>`)
        + table(cols, rows, (id) => openDialog('events', Store.get('events', id)), 'No events yet.');
    },

    // The social plan: what goes out, when, and what is holding each piece up.
    // The rules and templates live in marketing/social-media/; this tab is the
    // status, so it travels with the rest of the app data.
    social() {
      const posts = Store.list('posts').slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      const t = today();
      const weekOut = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      const live = (p) => p.status !== 'posted' && p.status !== 'dropped';
      const crossPosts = posts.filter((p) => live(p) && (p.wellperion || /wellperion/i.test(p.channel || '')));
      const late = posts.filter((p) => live(p) && p.date && p.date < t);
      const soon = posts.filter((p) => live(p) && p.date >= t && p.date <= weekOut);
      const ready = posts.filter((p) => live(p) && (p.status === 'draft' || p.status === 'scheduled'));
      const postedThisMonth = posts.filter((p) => p.status === 'posted' && (p.date || '').slice(0, 7) === t.slice(0, 7));

      if (!posts.length) {
        return head('Social', '<button class="primary" id="btn-new">+ Post</button>')
          + '<div class="panel"><h2>소셜 플랜</h2>'
          + '<p style="color:var(--muted);margin:0 0 12px">인스타그램 @glass_court와 네이버 블로그 계획을 여기서 관리합니다. 규칙과 템플릿은 <code>marketing/social-media/</code>에 있고, 이 탭은 <strong>무엇이 언제 나가는지, 지금 무엇이 막혀 있는지</strong>를 봅니다.</p>'
          + '<button class="primary" id="btn-seed-social">10–11월 계획 불러오기 · ' + SOCIAL_PLAN.length + '건 (10/1 → 11/28)</button></div>';
      }

      // What is holding posts up, most-blocking first.
      const blockers = new Map();
      for (const p of posts.filter((x) => live(x) && x.blocker)) blockers.set(p.blocker, (blockers.get(p.blocker) || []).concat([p]));
      const blocked = [...blockers.entries()].sort((a, b) => b[1].length - a[1].length);

      // Planned share per pillar against the target mix.
      const plannedTotal = posts.filter(live).length || 1;
      const mix = PILLARS.map((p) => {
        const n = posts.filter((x) => x.pillar === p.k && live(x)).length;
        return Object.assign({}, p, { n, pct: Math.round((n / plannedTotal) * 100) });
      });

      const dday = (d) => {
        if (!d) return '';
        const days = Math.round((new Date(d) - new Date(t)) / 864e5);
        return days === 0 ? '오늘' : days > 0 ? 'D-' + days : -days + '일 지남';
      };
      const mark = (p) => (live(p) && p.date && p.date < t ? ' style="border-left:3px solid var(--bad);padding-left:6px"' : '');
      const sub = (s) => (s ? '<div class="sub">' + esc(s) + '</div>' : '');
      const cols = [
        { h: 'Date', f: (p) => '<strong' + mark(p) + '>' + fmtDate(p.date) + '</strong>' + sub(dday(p.date)) },
        { h: 'Channel', f: (p) => (esc(p.channel) || '—')
          + (p.wellperion && !/wellperion/i.test(p.channel || '') ? '<div class="sub">+ @wellperion_squash</div>' : '')
          + (p.wellperion && !WELLPERION_OK.has(p.pillar) ? '<div class="blocker">미국 스쿼시 · 웰페리온 행사만 교차 게시</div>' : '') },
        { h: 'Pillar', f: (p) => '<span class="pill" style="background:' + pillarOf(p.pillar).color + ';color:#fff">' + esc(pillarOf(p.pillar).label) + '</span>' },
        { h: 'Post', f: (p) => '<strong>' + esc(p.title) + '</strong>' + sub(p.titleEn) + sub(p.notes), wrap: true },
        { h: 'Format', f: (p) => esc(p.format) || '—' },
        { h: 'CTA', f: (p) => esc(p.cta) || '—' },
        { h: '막는 것', f: (p) => (p.blocker && live(p) ? '<span class="blocker">' + esc(p.blocker) + '</span>' : '—') },
        { h: 'Status', f: (p) => pill(p.status) },
      ];

      const card = (n, l) => '<div class="card"><div class="num">' + n + '</div><div class="label">' + l + '</div></div>';
      const blockList = blocked.map(([b, list]) =>
        '<li><strong>' + esc(b) + '</strong> — ' + list.length + '건: '
        + list.map((p) => fmtDate(p.date) + ' ' + esc(p.title.slice(0, 20))).join(' · ') + '</li>').join('');
      const legend = mix.map((p) =>
        '<div><i style="background:' + p.color + '"></i><span><strong>' + esc(p.label) + '</strong> · ' + esc(p.job) + '</span>'
        + '<span class="n">' + p.n + '건 · ' + p.pct + '% <span style="opacity:.6">(목표 ' + p.share + '%)</span></span></div>').join('');
      const bars = mix.map((p) => '<span style="width:' + p.pct + '%;background:' + p.color + '" title="' + esc(p.label) + ' ' + p.pct + '%"></span>').join('');

      const hasPlan = posts.some((p) => (p.date || '') >= '2026-11-01');
      const oldRows = posts.filter((p) => (p.date || '') < '2026-10-01');
      return head('Social',
        (oldRows.length ? '<button class="ghost" id="btn-purge-old">이전 계획 정리 · ' + oldRows.length + '건 삭제</button> ' : '')
        + (hasPlan ? '' : '<button class="ghost" id="btn-seed-social">10–11월 계획 불러오기</button> ')
        + '<button class="primary" id="btn-new">+ Post</button>')
        + '<div class="cards">'
        + card(late.length, '밀린 게시물') + card(soon.length, '이번 주 (7일)') + card(ready.length, '원고 · 예약 완료')
        + card(postedThisMonth.length, t.slice(0, 7) + ' 게시 완료') + card(crossPosts.length, '@wellperion_squash')
        + '</div>'
        + '<p style="color:var(--muted);font-size:12px;margin:-4px 0 14px">@glass_court와 블로그는 모든 내용, <strong>@wellperion_squash는 미국 스쿼시와 웰페리온에서 열리는 행사만</strong>. 교차 게시할 글은 게시물의 체크박스로 표시합니다.</p>'
        + (blocked.length
          ? '<div class="panel" style="margin-bottom:16px"><h2>막고 있는 결정 ' + blocked.length + '가지</h2><ul>' + blockList + '</ul>'
            + '<p style="color:var(--muted);font-size:12px;margin:10px 0 0">각 게시물의 "Blocked by" 칸에서 모은 것입니다. 결정이 나면 그 칸을 비우세요.</p></div>'
          : '')
        + table(cols, posts, (id) => openDialog('posts', Store.get('posts', id)), 'No posts yet.', { tbl: 'social' })
        + '<div class="two-col" style="margin-top:16px">'
        + '<div class="panel"><h2>주간 리듬</h2><div class="rhythm">'
        + '<div><b>화</b><span>릴스 30–60초 — Science of Squash / 기본 전술 · 07:30–08:30 또는 20:30–21:30</span></div>'
        + '<div><b>수</b><span>네이버 블로그 1,000–1,500자 · 07:00 발행</span></div>'
        + '<div><b>목</b><span>스토리 1–2장 — 블로그 링크 아웃</span></div>'
        + '<div><b>금</b><span>카드뉴스 5–7장 — 주니어 / 회원 이야기 / 시설</span></div>'
        + '<div><b>일</b><span>세션 현장 스토리 3–5장 + 저녁 리캡 · 19:00–21:00</span></div>'
        + '<div><b>월</b><span>20분 점검 — 지난주 숫자, 이번 주 촬영 목록, 동의서</span></div>'
        + '</div><p style="color:var(--muted);font-size:12px;margin:12px 0 0">시간이 없는 주의 최소선: 화요일 릴스 + 일요일 세션 스토리. 일요일 세션 커버리지는 거르지 않습니다 — 전환이 일어나는 자리입니다.</p></div>'
        + '<div class="panel"><h2>콘텐츠 믹스 <span class="muted-note">남은 ' + plannedTotal + '건 기준</span></h2>'
        + '<div class="mix">' + bars + '</div><div class="mix-legend">' + legend + '</div></div>'
        + '</div>'
        + '<div class="two-col" style="margin-top:16px">'
        + '<div class="panel"><h2>캡션 패턴</h2><pre class="caption-pattern">{한국어 헤드라인 — 인사이트, 25자 이하}\n\n{한국어 본문 3–6줄: 주장 → 근거 → 코트에서 할 것}\n\n{부드러운 CTA — 신청 / 저장 / 블로그 / 문의}\n\n—\n{영어 2–3문장 — 번역이 아니라 원문처럼}\n\nGlass Court Squash Academy at Wellperion · Coach 이상훈\n\n{해시태그 10–15개: 코어 + 필러 1세트}</pre>'
        + '<p style="color:var(--muted);font-size:12px;margin:10px 0 0">한국어 먼저. 인사이트는 하나만. 숫자는 집계만 (미성년자 실명 금지). 가격은 쓰지 않습니다 — 가격은 웰페리온 데스크의 일입니다.</p></div>'
        + '<div class="panel"><h2>해시태그</h2>'
        + '<p style="margin:0 0 6px"><strong>코어 (매 게시물)</strong><br><span style="color:var(--muted);font-size:12.5px">#GlassCourt #GCSquash #GlassCourtSquashAcademy #웰페리온 #웰페리온스쿼시 #스쿼시 #squash #한남동스쿼시 #squashseoul #squashkorea</span></p>'
        + '<p style="margin:10px 0 6px"><strong>필러 1세트만 추가</strong><br><span style="color:var(--muted);font-size:12.5px">Science → #ScienceOfSquash #스쿼시훈련 · 기본 전술 → #기본스쿼시전술 #squashtactics · 주니어 → #주니어스쿼시 #collegesquash · 세션 → #GlassCourtTrainingSessions #스쿼시대회</span></p>'
        + '<p style="margin:10px 0 0;color:var(--bad);font-size:12.5px"><strong>절대 쓰지 않음</strong> — #헬스 #다이어트 #할인 #이벤트특가 #맞팔 #선팔</p>'
        + '<p style="color:var(--muted);font-size:12px;margin:12px 0 0">전체 규칙: <code>platform-playbook.md</code> · 캡션 8종: <code>post-templates.md</code> · 제작: <code>instagram-reel-template.md</code>, <code>instagram-card-news-template.md</code></p></div>'
        + '</div>'
        + socialMetricsHtml();
    },
  };

  // Two pieces a week — what fits around full-time coaching. The first three weeks
  // spend what is already made (the drop-shot post, US junior Parts 1 and 2, the seven rendered
  // How We Decide cards), so the work is filming and rendering, not writing. One
  // shoot feeds that week's Reel and that week's blog post. No events in October —
  // Training Sessions and the Tournament Series were cancelled; 웰림픽 스쿼시컵 runs
  // in November, so its announcement sits in late October.
  const SOCIAL_PLAN = [
    { date: '2026-10-01', channel: 'Instagram @glass_court', pillar: 'science', status: 'idea', wellperion: false, title: '릴스 #1 — 주제 미정', titleEn: 'Reel #1 — topic to be decided', format: '릴스 30–45초', cta: '전체 글 → 블로그', blocker: '릴스 주제', notes: '아시안게임 주간 직후 첫 게시물 — 새 팔로워를 레슨으로 넘기는 자리. 후보: 프로 vs 동호인 비교 · 3초 진단 · AG 패턴 재현 · 코치 랠리 · 장비 팁. 드롭샷 클립 2개는 주제와 상관없이 10/2 블로그에 필요' },
    { date: '2026-10-02', channel: 'Naver blog', pillar: 'science', status: 'draft', wellperion: false, title: '드롭샷은 손목이 아니라 발이 먼저입니다', titleEn: 'Drop shots start with the feet, not the wrist', format: '1,200자 + 클립 2 + 다이어그램', cta: '레슨 상담 → 데스크', blocker: '드롭샷 클립 2개', notes: '본문·다이어그램 완성 (blog/2026-09-16-drop-shot-feet-first.md). 클립만 붙이면 발행' },
    { date: '2026-10-06', channel: 'Instagram @glass_court', pillar: 'junior', status: 'idea', wellperion: true, title: '미국 주니어 스쿼시, 랭킹은 이렇게 매겨집니다', titleEn: 'How US junior squash rankings actually work', format: '카드뉴스 6장 — cards/us-junior-part1-01~06.png (렌더 완료)', cta: '보딩스쿨·대학 진학 1:1 상담', blocker: '', notes: '웰페리온 계정에도 (미국 스쿼시). 카드·캡션 모두 준비됨 — 올리기만 하면 됩니다 (us-junior-instagram.md)' },
    { date: '2026-10-07', channel: 'Naver blog', pillar: 'junior', status: 'draft', wellperion: false, title: '미국 주니어 스쿼시 Part 1 — 랭킹과 대회 출전', titleEn: 'US junior squash, Part 1: rankings', format: '긴 글 + 카드 3장', cta: '보딩스쿨·대학 진학 1:1 상담', blocker: '', notes: '본문 완성 · 사실 확인 완료. 카드가 늦으면 글만 먼저 발행 가능' },
    { date: '2026-10-13', channel: 'Instagram @glass_court', pillar: 'junior', status: 'idea', wellperion: true, title: '랭킹보다 레이팅 — 미국 대학 코치가 보는 숫자', titleEn: 'Coaches read the rating, not the ranking', format: '카드뉴스 6장 — cards/us-junior-part2-01~06.png (렌더 완료)', cta: '진학 상담', blocker: '', notes: '웰페리온 계정에도 (미국 스쿼시). 카드·캡션 모두 준비됨 (us-junior-instagram.md)' },
    { date: '2026-10-14', channel: 'Naver blog', pillar: 'junior', status: 'draft', wellperion: false, title: '미국 주니어 스쿼시 Part 2 — 레이팅', titleEn: 'US junior squash, Part 2: ratings', format: '긴 글 + 캐러셀', cta: '진학 1:1 상담', blocker: '', notes: '사실 확인 완료 — 보딩스쿨 문단만 추가하면 발행' },
    { date: '2026-10-20', channel: 'Instagram @glass_court', pillar: 'tactics', status: 'idea', wellperion: false, title: '릴스 #2 — 주제 미정', titleEn: 'Reel #2 — topic to be decided', format: '릴스 30–45초', cta: '저장 → 다음 연습에서 확인', blocker: '릴스 주제', notes: '릴스 #1과 같은 시리즈로 이어갈지, 다른 포맷으로 갈지는 #1 반응을 보고 결정' },
    { date: '2026-10-21', channel: 'Naver blog', pillar: 'science', status: 'idea', wellperion: false, title: '부상 없이 오래 치는 법: 웜업에 15분을 쓰는 이유', titleEn: 'Why we spend 15 minutes on the warm-up', format: '긴 글 + 웜업 5동작 (사진 각 1장)', cta: '성인 프라이빗 레슨 상담', blocker: '', notes: '웜업 5동작 사진은 레슨 날 한 번에' },
    { date: '2026-10-24', channel: 'Instagram @wellperion_squash', pillar: 'event', status: 'idea', wellperion: true, title: '웰림픽 스쿼시컵 — 11월 8일 (일)', titleEn: 'Wellympic Squash Cup — Sunday 8 November', format: '카드뉴스 4장 (날짜 · 대상 · 방식 · 신청)', cta: '참가 신청 → 데스크 / 프로필 링크', blocker: '참가 방식 · 신청 마감일', notes: '양 계정 (웰페리온에서 열리는 행사). 날짜 확정 2026-09-25. 히어로 숫자는 11.8' },
    { date: '2026-10-27', channel: 'Instagram @glass_court', pillar: 'science', status: 'idea', wellperion: false, title: '뇌는 공보다 먼저 움직인다 — 의사결정 속도', titleEn: 'The brain moves before the ball', format: '카드뉴스 7장 — 이미 렌더된 How We Decide 카드', cta: '전체 시리즈 → 블로그', blocker: '', notes: 'blog/cards/how-we-decide-01~07.png 그대로 사용. 제작 시간 0' },
    { date: '2026-10-28', channel: 'Naver blog', pillar: 'science', status: 'idea', wellperion: false, title: '《How We Decide》 총정리 — 코트 위의 의사결정', titleEn: 'How We Decide: the court version', format: '긴 글 (시리즈 5부)', cta: '레슨 상담', blocker: 'Part 3 링크', notes: '초안 있음 (blog/how-we-decide-part5-summary.md)' },
    { date: '2026-10-31', channel: 'Instagram @glass_court', pillar: 'member', status: 'idea', wellperion: false, title: '10월의 코트: 한 달의 순간들', titleEn: 'October on court', format: '카드뉴스 6장', cta: '체험 문의', blocker: '', notes: '10월 촬영본 정리. 주니어 얼굴은 서면 동의된 경우만' },

    // November — 웰림픽 스쿼시컵 (2026-11-08, 일). Three weeks of build-up, the day
    // itself, and two weeks of reusing what the day produced.
    { date: '2026-11-03', channel: 'Instagram @glass_court', pillar: 'event', status: 'idea', wellperion: true, title: '웰림픽 D-5 — 대회 주간에 하면 좋은 준비', titleEn: 'Five days out: how to arrive ready', format: '릴스 45초', cta: '참가 신청 마감 임박 → 데스크', blocker: '참가 방식 · 신청 마감일', notes: '대회 전 주 훈련·워밍업·컨디션. 참가자에게도 유용하고 비참가자에게는 대회 존재를 알림' },
    { date: '2026-11-04', channel: 'Naver blog', pillar: 'event', status: 'idea', wellperion: false, title: '웰림픽 스쿼시컵 안내 — 부문 · 규정 · 타임테이블', titleEn: 'Wellympic Squash Cup: format, rules, schedule', format: '안내 글 + 대진 방식 그림', cta: '참가 신청 → 데스크', blocker: '부문 · 정원 · 타임테이블', notes: '검색으로 들어오는 사람을 위한 공식 안내. 대회 당일까지 계속 갱신' },
    { date: '2026-11-08', channel: 'Instagram @wellperion_squash', pillar: 'event', status: 'idea', wellperion: true, title: '웰림픽 스쿼시컵 현장', titleEn: 'Wellympic Squash Cup, live', format: '스토리 5장 (라이브) + 저녁 리캡 1건', cta: '다음 대회 알림 받기', blocker: '', notes: '대회 당일. 스토리는 경기 중, 리캡은 당일 저녁 19–21시. 촬영 담당을 미리 정해 둘 것' },
    { date: '2026-11-10', channel: 'Instagram @glass_court', pillar: 'event', status: 'idea', wellperion: true, title: '웰림픽 스쿼시컵 결과', titleEn: 'Wellympic Squash Cup results', format: '카드뉴스 5장 (부문별 결과 · 이니셜)', cta: '다음 대회 사전 등록', blocker: '대회 결과', notes: '미성년자는 이니셜만. instagram-card-news-template.md Example B 구조' },
    { date: '2026-11-11', channel: 'Naver blog', pillar: 'science', status: 'idea', wellperion: false, title: '웰림픽 리뷰 — 결승에서 반복된 세 장면', titleEn: 'Three patterns that decided the final', format: '긴 글 + 사진 · 클립', cta: '레슨 상담', blocker: '대회 결과', notes: '대회를 Science of Squash 소재로 재사용. 이름 대신 장면으로 설명' },
    { date: '2026-11-17', channel: 'Instagram @glass_court', pillar: 'tactics', status: 'idea', wellperion: false, title: '대회에서 가장 많이 나온 실수', titleEn: 'The mistake we saw most at the tournament', format: '릴스 45초', cta: '저장 → 다음 연습에서', blocker: '', notes: '11/8 촬영본 재사용. 대회 참가자들이 자기 경기를 떠올리게 되는 자리' },
    { date: '2026-11-18', channel: 'Naver blog', pillar: 'tactics', status: 'idea', wellperion: false, title: '대회가 끝나고: 다음 대회까지 4주 훈련 계획', titleEn: 'Four weeks to the next tournament', format: '긴 글 + 주차별 표', cta: '성인 프라이빗 레슨 상담', blocker: '', notes: '대회 직후 동기가 가장 높은 시점의 전환 글' },
    { date: '2026-11-24', channel: 'Instagram @glass_court', pillar: 'member', status: 'idea', wellperion: false, title: '첫 대회에 나간 회원 이야기', titleEn: 'A member\'s first tournament', format: '단일 사진 + 3줄 인용', cta: '댓글 · 체험 문의', blocker: '서면 동의', notes: '웰림픽 참가자 중 한 명. 이니셜 또는 성만' },
    { date: '2026-11-25', channel: 'Naver blog', pillar: 'junior', status: 'idea', wellperion: false, title: '겨울 시즌 주니어 대회 캘린더와 준비법', titleEn: 'The winter junior calendar', format: '긴 글 + 일정 표', cta: '주니어 상담 → 데스크', blocker: '겨울 대회 일정', notes: '국내 겨울 대회 + 미국 시즌을 함께 보는 글이면 웰페리온 계정에도 교차 가능' },
    { date: '2026-11-28', channel: 'Instagram @glass_court', pillar: 'member', status: 'idea', wellperion: false, title: '11월의 코트: 웰림픽이 남긴 것', titleEn: 'November on court', format: '카드뉴스 6장', cta: '체험 문의', blocker: '', notes: '대회 사진 중심. 동의된 얼굴만' },
  ];

  /** Load the plan: drop anything left over from before October, add what is missing. */
  // The one event the plan hangs on. Only the date is settled (owner, 2026-09-25);
  // 부문 · 정원 · 신청 방식 are still open, so the record carries the date and says so.
  const WELLYMPIC = {
    name: '웰림픽 스쿼시컵',
    type: 'tournament',
    status: 'planned',
    date: '2026-11-08',
    venue: '웰페리온 스포츠센터 스쿼시코트 (한남동)',
    owner: '이상훈',
    notes: '일정만 확정 (2026-09-25). 미정: 부문 · 정원 · 신청 방식 · 신청 마감일 · 타임테이블.\n소셜: 10/24 예고 → 11/3 D-5 → 11/8 현장 → 11/10 결과 (Social 탭).',
  };

  /** Rows from a calendar that is over: removed on request, whatever their status. */
  function purgeOldPosts() {
    const old = Store.list('posts').filter((p) => (p.date || '') < '2026-10-01');
    if (!old.length) return;
    const posted = old.filter((p) => p.status === 'posted').length;
    const msg = `10월 이전 게시물 ${old.length}건을 삭제합니다.`
      + (posted ? `\n(게시 완료로 표시된 ${posted}건도 함께 삭제됩니다.)` : '')
      + '\n계속할까요?';
    if (!confirm(msg)) return;
    Store.batch(() => { for (const p of old) Store.remove('posts', p.id); });
    render();
  }

  function seedSocialPlan() {
    const have = new Set(Store.list('posts').map((p) => p.date + '|' + p.title));
    let added = 0, closed = 0;
    Store.batch(() => {
      // Anything before October that never went out is removed, not archived:
      // the tab is the current plan, and a list of things that did not happen is noise.
      for (const p of Store.list('posts')) {
        if (p.date < '2026-10-01' && p.status !== 'posted') { Store.remove('posts', p.id); closed++; }
      }
      for (const p of SOCIAL_PLAN) {
        if (have.has(p.date + '|' + p.title)) continue;
        Store.upsert('posts', Object.assign({}, p));
        added++;
      }
      // The tournament itself goes on the Events tab, date only.
      const known = Store.list('events').find((e) => e.name === WELLYMPIC.name && e.date === WELLYMPIC.date);
      if (!known) Store.upsert('events', Object.assign({}, WELLYMPIC));
    });
    render();
    if (closed) alert(`10–11월 계획 ${added}건을 불러왔습니다.\n10월 이전의 미발행 항목 ${closed}건은 삭제했습니다 (게시된 것은 그대로 둡니다).`);
  }


  // ---------- Social: numbers that fill themselves in ----------
  // Naver has no API for blog visitors (the old unofficial endpoint answers 204 since
  // 2026), so those are typed in monthly. Everything else comes from apps-script/Social.gs:
  // the blog's RSS says which posts are really published, the Naver search API says where
  // they rank, and Instagram insights (professional account only) give reach and saves.
  const scriptSource = () => (Store.settings().sheet.sources || []).find((x) => /script\.google\.com/.test(x.url || ''));
  async function socialCall(action, params) {
    const src = scriptSource();
    if (!src) throw new Error('Google Sheet 소스가 없습니다 (Members → Google Sheet).');
    const u = new URL(src.url);
    u.search = '';
    u.searchParams.set('action', action);
    u.searchParams.set('token', tokenFor(src.url, src.token));
    for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
    const res = await fetch(u.toString(), { redirect: 'follow' });
    const j = await res.json();
    if (j.ok === false) throw new Error(j.error || 'unknown error');
    return j;
  }

  /** Mark blog rows posted when the post actually shows up in the blog's RSS feed. */
  async function checkBlogPosts(btn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = '블로그 확인 중…';
    try {
      const feed = await socialCall('blog-rss');
      const items = feed.items || [];
      const norm = (s) => String(s || '').replace(/[\s·—–\-:,.!?()[\]"']/g, '').toLowerCase();
      const matched = [];
      Store.batch(() => {
        for (const p of Store.list('posts')) {
          if (p.channel !== 'Naver blog' || p.status === 'posted' || p.status === 'dropped') continue;
          const key = norm(p.title).slice(0, 12);
          const hit = items.find((it) => key && norm(it.title).includes(key))
            || items.find((it) => it.date === p.date);
          if (!hit) continue;
          Store.upsert('posts', Object.assign({}, p, { status: 'posted', postedAt: hit.date, url: hit.link }));
          matched.push(`${hit.date} ${p.title}`);
        }
      });
      state.blogFeed = { at: new Date().toISOString(), count: items.length, newest: items[0] ? items[0].date : '' };
      render();
      alert(matched.length
        ? `블로그 ${feed.blog}: 발행 확인 ${matched.length}건\n\n` + matched.join('\n')
        : `블로그 ${feed.blog}: RSS ${items.length}건, 새로 발행된 계획 글은 없습니다.` + (items[0] ? `\n가장 최근 글: ${items[0].date} ${items[0].title}` : ''));
    } catch (err) {
      alert('블로그 발행 확인 실패: ' + err.message + '\n\napps-script/Social.gs를 배포하고 Script property BLOG_ID를 설정했는지 확인하세요.');
    }
    btn.disabled = false; btn.textContent = label;
  }

  /** Instagram numbers + keyword ranks, as collected by the Apps Script triggers. */
  async function loadSocialStats(btn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = '불러오는 중…';
    try {
      state.socialStats = await socialCall('social-stats');
      state.socialStats.at = new Date().toISOString();
      render();
    } catch (err) {
      alert('지표를 불러오지 못했습니다: ' + err.message + '\n\n아직 설정 전이라면 apps-script/README.md → "노출 지표"를 보세요.');
      btn.disabled = false; btn.textContent = label;
    }
  }

  /** The bottom half of the Social tab: what the numbers say, and the monthly log. */
  function socialMetricsHtml() {
    const s = state.socialStats;
    const stats = (s && s.stats) || [];
    const media = (s && s.media) || [];
    const ranks = (s && s.ranks) || [];
    const last = stats[stats.length - 1];
    const num = (v) => (v === '' || v == null ? '—' : Number(v).toLocaleString('ko-KR'));

    // Keyword ranks: the newest check per keyword.
    const latestRank = new Map();
    for (const r of ranks) latestRank.set(r['키워드'], r);
    const rankRows = [...latestRank.values()].sort((a, b) => (Number(a['순위']) || 99) - (Number(b['순위']) || 99));

    const kpis = Store.list('kpi').slice().sort((a, b) => (b.month || '').localeCompare(a.month || ''));
    const kpiCols = [
      { h: '월', f: (r) => `<strong>${esc(r.month)}</strong>` },
      { h: '팔로워', f: (r) => num(r.igFollowers) },
      { h: '도달 30일', f: (r) => num(r.igReach) },
      { h: '저장', f: (r) => num(r.igSaves) },
      { h: '프로필 조회', f: (r) => num(r.igProfile) },
      { h: 'DM · 문의', f: (r) => num(r.igDms) },
      { h: '블로그 방문', f: (r) => num(r.blogVisits) },
      { h: '예약', f: (r) => num(r.bookings) },
      { h: 'Notes', f: (r) => esc(r.notes || ''), wrap: true },
    ];

    const noRow = () => {}; // these tables are read-only
    const mediaRows = media.slice(0, 8).map((m, i) => Object.assign({ id: 'm' + i }, m));
    const mediaCols = [
      { h: '게시일', f: (m) => esc(m['게시일']) },
      { h: '형식', f: (m) => esc(m['형식']) },
      { h: '첫 줄', f: (m) => `<a href="${esc(m['링크'])}" target="_blank" rel="noopener">${esc(m['첫 줄'])}</a>`, wrap: true },
      { h: '도달', f: (m) => num(m['reach']) },
      { h: '저장', f: (m) => num(m['saved']) },
      { h: '공유', f: (m) => num(m['shares']) },
      { h: '좋아요', f: (m) => num(m['likes']) },
    ];
    const rankCols = [
      { h: '키워드', f: (r) => `<strong>${esc(r['키워드'])}</strong>` },
      { h: '순위', f: (r) => (Number(r['순위']) ? `<span class="pill ${Number(r['순위']) <= 10 ? 'ok' : 'warn'}">${esc(r['순위'])}위</span>` : '<span class="pill">30위 밖</span>') },
      { h: '확인일', f: (r) => esc(r['날짜']) },
      { h: '전체 검색결과', f: (r) => num(r['전체 검색결과']) },
      { h: '링크', f: (r) => (r['링크'] ? `<a href="${esc(r['링크'])}" target="_blank" rel="noopener">글 보기</a>` : '—') },
    ];

    let metrics = '';
    if (!s) {
      metrics = '<p style="color:var(--muted);margin:0">인스타그램 도달 · 저장과 네이버 검색 노출 순위는 Apps Script가 모아 둡니다. '
        + '설정 전이라면 <code>apps-script/README.md</code> → “노출 지표”를 보세요. 인스타그램은 <strong>프로페셔널(비즈니스/크리에이터) 계정</strong>이어야 인사이트가 존재합니다.</p>';
    } else if (!last && !rankRows.length) {
      metrics = '<p style="color:var(--muted);margin:0">시트에 아직 기록이 없습니다. Apps Script에서 <code>socialStatus()</code>로 설정 상태를 확인하고, <code>installSocialTriggers()</code>로 수집을 켜세요.</p>';
    } else {
      const card = (n, l) => '<div class="card"><div class="num">' + n + '</div><div class="label">' + l + '</div></div>';
      metrics = (last
        ? '<div class="cards" style="margin-bottom:12px">'
          + card(num(last['팔로워']), '팔로워 · ' + esc(last['계정'] || ''))
          + card(num(last['reach']), '도달 (' + esc(last['날짜']) + ')')
          + card(num(last['views']), '조회')
          + card(num(last['profile_views']), '프로필 조회')
          + '</div>'
        : '')
        + (mediaRows.length
          ? '<h3 style="font-size:13px;margin:12px 0 6px;color:var(--muted)">최근 게시물</h3>'
            + table(mediaCols, mediaRows, noRow, '아직 없습니다.', { tbl: 'igmedia' })
          : '')
        + (rankRows.length
          ? '<h3 style="font-size:13px;margin:16px 0 6px;color:var(--muted)">네이버 검색 노출 (키워드별 최신)</h3>'
            + table(rankCols, rankRows.map((r, i) => Object.assign({ id: 'r' + i }, r)), noRow, '아직 없습니다.', { tbl: 'igrank' })
          : '');
    }

    return '<div class="two-col" style="margin-top:16px">'
      + '<div class="panel"><div class="panel-head" style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap">'
      + '<h2 style="margin:0">노출 지표</h2>'
      + '<span style="display:flex;gap:6px"><button class="ghost" id="btn-blog-check">블로그 발행 확인</button>'
      + '<button class="ghost" id="btn-social-stats">' + (s ? '새로고침' : '지표 불러오기') + '</button></span></div>'
      + (state.blogFeed ? `<p style="color:var(--muted);font-size:12px;margin:0 0 10px">블로그 RSS ${state.blogFeed.count}건 · 최근 글 ${esc(state.blogFeed.newest)}</p>` : '<div style="height:6px"></div>')
      + metrics + '</div>'
      + '<div class="panel"><div class="panel-head" style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap">'
      + '<h2 style="margin:0">월간 지표</h2><button class="primary" id="btn-new-kpi">+ 이번 달</button></div>'
      + table(kpiCols, kpis, (id) => openDialog('kpi', Store.get('kpi', id)), '아직 기록이 없습니다. 월 첫 월요일에 인스타 인사이트 · 블로그 통계 · 앱 예약 수를 한 줄로 남기세요.', { tbl: 'kpi' })
      + '<p style="color:var(--muted);font-size:12px;margin:10px 0 0">첫 4주 목표: 팔로워 +60 · 저장 40 이상 · DM 10건 이상 · 인스타/블로그發 예약 4건 이상 (기준 2026-09-12: 팔로워 884, 블로그 누적 13,000+ 방문).</p>'
      + '</div></div>';
  }

  // ---------- Render & wiring ----------
  const viewEl = $('#view');
  function render() {
    rowHandlers = [];
    viewEl.innerHTML = views[state.view]();
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));

    // Row click handlers: tables are rendered in order, one handler per table.
    viewEl.querySelectorAll('table[data-rh]').forEach((tbl) => {
      const handler = rowHandlers[+tbl.dataset.rh];
      if (typeof handler !== 'function') return;
      tbl.querySelectorAll('tbody tr[data-id]').forEach((tr) => { tr.onclick = () => handler(tr.dataset.id); });
    });

    const newBtn = $('#btn-new');
    if (newBtn) newBtn.onclick = () => openDialog({ customers: 'customers', campaigns: 'campaigns', events: 'events', social: 'posts' }[state.view]);
    const seedBtn = $('#btn-seed-social');
    if (seedBtn) seedBtn.onclick = () => seedSocialPlan();
    const purgeBtn = $('#btn-purge-old');
    if (purgeBtn) purgeBtn.onclick = () => purgeOldPosts();
    const kpiBtn = $('#btn-new-kpi');
    if (kpiBtn) kpiBtn.onclick = () => openDialog('kpi', Store.list('kpi').find((r) => r.month === today().slice(0, 7)));
    const blogBtn = $('#btn-blog-check');
    if (blogBtn) blogBtn.onclick = () => checkBlogPosts(blogBtn);
    const statsBtn = $('#btn-social-stats');
    if (statsBtn) statsBtn.onclick = () => loadSocialStats(statsBtn);
    const newCall = $('#btn-new-call');
    if (newCall) newCall.onclick = () => openDialog('calls');

    viewEl.querySelectorAll('[data-goto]').forEach((el) => {
      el.onclick = () => { state.view = el.dataset.goto; location.hash = '#' + state.view; render(); };
    });
    // 스케줄: week navigation, the coach chips and a forced re-read of the months on screen.
    viewEl.querySelectorAll('[data-week]').forEach((el) => {
      el.onclick = () => {
        const step = el.dataset.week;
        state.weekStart = step === 'today' ? mondayOf(today()) : addDays(state.weekStart || mondayOf(today()), Number(step));
        render();
      };
    });
    viewEl.querySelectorAll('[data-sched-coach]').forEach((el) => {
      el.onclick = () => { state.schedCoach = el.dataset.schedCoach; render(); };
    });
    viewEl.querySelectorAll('[data-month]').forEach((el) => {
      el.onclick = () => {
        const d = new Date((state.weekStart || mondayOf(today())) + 'T00:00:00');
        d.setMonth(d.getMonth() + Number(el.dataset.month));
        state.weekStart = mondayOf(ymd(d));
        render();
      };
    });
    viewEl.querySelectorAll('[data-sched-tab]').forEach((el) => {
      el.onclick = () => { state.schedTab = el.dataset.schedTab; render(); };
    });
    viewEl.querySelectorAll('[data-sched-unit]').forEach((el) => {
      el.onclick = () => { state.schedUnit = el.dataset.schedUnit; render(); };
    });
    viewEl.querySelectorAll('[data-sched-range]').forEach((el) => {
      el.onclick = () => { state.schedRange = el.dataset.schedRange; tbl('sched').limit = tbl('sched').initial; tbl('schedtime').limit = tbl('schedtime').initial; render(); };
    });
    const schedAll = $('#btn-sched-all');
    if (schedAll) schedAll.onclick = () => {
      state.schedAll = !state.schedAll;
      render();
      if (state.schedAll) loadSchedule(Array.from(new Set(schedScope().months.filter(Boolean))));
    };
    const schedCsv = $('#btn-sched-csv');
    if (schedCsv) schedCsv.onclick = () => downloadScheduleCSV();
    const schedCsvRaw = $('#btn-sched-csv-raw');
    if (schedCsvRaw) schedCsvRaw.onclick = () => downloadScheduleRawCSV();
    const schedBtn = $('#btn-sched-refresh');
    if (schedBtn) schedBtn.onclick = () => {
      const start = state.weekStart || mondayOf(today());
      loadSchedule(Array.from(new Set([0, 6].map((i) => addDays(start, i).slice(0, 7)))), true);
    };

    const q = $('#q');
    if (q) { q.oninput = () => { state.q = q.value; render(); const el = $('#q'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }; }
    const filter = $('#filter');
    if (filter) filter.onchange = () => { state.filter = filter.value; render(); };
    const tableOf = (el) => tbl((el.closest('[data-tbl]') || {}).dataset ? (el.closest('[data-tbl]').dataset.tbl || 'members') : 'members');
    viewEl.querySelectorAll('th[data-sort]').forEach((el) => {
      el.onclick = () => { const ts = tableOf(el); const k = el.dataset.sort; ts.sort = { k, dir: ts.sort.k === k ? -ts.sort.dir : 1 }; render(); };
    });
    // Column filters: selects/dates apply on change, text/number boxes as you type (focus restored after re-render).
    viewEl.querySelectorAll('tr.filters [data-fk]').forEach((el) => {
      const apply = () => {
        const ts = tableOf(el);
        const k = el.dataset.fk, part = el.dataset.part;
        if (part) ts.colFilters[k] = Object.assign({}, ts.colFilters[k] || {}, { [part]: el.value });
        else ts.colFilters[k] = el.value;
        const wrap = el.closest('[data-tbl]'); const tkey = wrap ? wrap.dataset.tbl : '';
        const sel = `[data-tbl="${tkey}"] tr.filters [data-fk="${k}"]${part ? `[data-part="${part}"]` : ''}`;
        const pos = el.selectionStart;
        render();
        const again = viewEl.querySelector(sel);
        if (again && el.tagName !== 'SELECT' && el.type !== 'date') { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) { /* number inputs */ } }
      };
      if (el.tagName === 'SELECT' || el.type === 'date') el.onchange = apply; else el.oninput = apply;
    });
    const conv = viewEl.querySelector('details.conv-report');
    if (conv) conv.ontoggle = () => { state.convOpen = conv.open; };
    viewEl.querySelectorAll('select.lead-status').forEach((el) => {
      el.onclick = (e) => e.stopPropagation(); // choosing a status must not open the row's dialog
      el.onchange = () => {
        const c = Store.get('customers', el.dataset.id); if (!c) return;
        c.leadStatus = el.value; c.leadStatusAt = new Date().toISOString();
        Store.upsert('customers', c); render();
      };
    });
    viewEl.querySelectorAll('.chip[data-chip-k]').forEach((el) => {
      el.onclick = () => {
        const ts = tbl(el.dataset.chipT || 'members');
        const k = el.dataset.chipK, v = el.dataset.chipV;
        if (k === 'clubDaysLeft') { const cur = ts.colFilters[k] || {}; const on = v === 'valid' ? cur.min === '0' : cur.max === '-1'; ts.colFilters[k] = on ? {} : (v === 'valid' ? { min: '0', max: '' } : { min: '', max: '-1' }); render(); return; }
        if (k === 'expiring') {
          const f = ts.colFilters, on = f.sessionsLeft && f.sessionsLeft.min === '1' && f.validUntil && f.validUntil.max;
          if (on) { delete f.sessionsLeft; delete f.validUntil; } else { f.sessionsLeft = { min: '1', max: '' }; f.validUntil = expiryWindow(); ts.sort = { k: 'validUntil', dir: 1 }; }
          render(); return;
        }
        if (k === 'sessionsLeft') ts.colFilters[k] = ts.colFilters[k] && ts.colFilters[k].max === '0' ? {} : { min: '', max: '0' };
        else ts.colFilters[k] = ts.colFilters[k] === v ? '' : v;
        render();
      };
    });
    viewEl.querySelectorAll('[data-trend]').forEach((el) => {
      el.onclick = () => { state.trendMonths = el.dataset.trend === 'all' ? 'all' : +el.dataset.trend; render(); };
    });
    viewEl.querySelectorAll('[data-yoy]').forEach((el) => {
      el.onclick = () => { state.yoyMetric = el.dataset.yoy; render(); };
    });
    viewEl.querySelectorAll('[data-rev-range]').forEach((el) => {
      el.onclick = () => { const v = el.dataset.revRange; state.revMonths = v === 'all' ? 'all' : Number(v); render(); };
    });
    viewEl.querySelectorAll('[data-fc-rate]').forEach((el) => {
      el.onclick = () => { state.fcRate = Number(el.dataset.fcRate); render(); };
    });
    { const b = viewEl.querySelector('#btn-fc-sched'); if (b) b.onclick = () => { const m = ymd(new Date()).slice(0, 7); loadSchedule([ymAdd(m, -1), m]); }; }
    viewEl.querySelectorAll('[data-rev-coach]').forEach((el) => {
      el.onclick = () => { state.revCoach = el.dataset.revCoach; render(); };
    });
    viewEl.querySelectorAll('[data-mix]').forEach((el) => {
      el.onclick = () => { state.mixView = el.dataset.mix; render(); };
    });
    viewEl.querySelectorAll('[data-churn-class]').forEach((el) => {
      el.onclick = () => { state.churnClass = el.dataset.churnClass; render(); };
    });
    viewEl.querySelectorAll('[data-trend-coach]').forEach((el) => {
      el.onclick = () => { state.trendCoach = el.dataset.trendCoach; render(); };
    });
    viewEl.querySelectorAll('figure.chart').forEach(wireChart);
    const historyBtn = $('#btn-history');
    if (historyBtn) historyBtn.onclick = () => rebuildMemberHistory(); // re-counts this month's tabs too, not just the cached table
    const rebuildBtn = $('#btn-history-rebuild');
    if (rebuildBtn) rebuildBtn.onclick = () => rebuildMemberHistory();
    const outBtn = $('#btn-out-customers');
    if (outBtn) outBtn.onclick = () => { tbl('members').colFilters = { sessionsLeft: { min: '', max: '0' } }; tbl('members').sort = { k: 'sessionsLeft', dir: 1 }; state.view = 'customers'; location.hash = '#customers'; render(); };
    const mailBtn = $('#btn-expiry-mail');
    if (mailBtn) mailBtn.onclick = () => sendExpiryMail(mailBtn);
    const reupTabs = viewEl.querySelectorAll('[data-reup-tab]');
    reupTabs.forEach((el) => { el.onclick = () => { state.reupTab = el.dataset.reupTab; render(); }; });
    const expBtn = $('#btn-expiring-customers');
    if (expBtn) expBtn.onclick = () => { tbl('members').colFilters = { sessionsLeft: { min: '1', max: '' }, validUntil: expiryWindow() }; tbl('members').sort = { k: 'validUntil', dir: 1 }; state.view = 'customers'; location.hash = '#customers'; render(); };
    const clearBtn = $('#btn-clear-filters');
    if (clearBtn) clearBtn.onclick = () => { tbl('members').colFilters = {}; render(); };
    viewEl.querySelectorAll('[data-page]').forEach((el) => {
      el.onclick = () => { const ts = tbl(el.dataset.page); const wrap = el.closest('[data-tbl]'); ts.limit = el.dataset.step === 'reset' ? ts.initial : ts.limit + 20; render();
        if (el.dataset.step === 'reset' && wrap) { const w = viewEl.querySelector(`[data-tbl="${wrap.dataset.tbl}"]`); if (w) w.scrollIntoView({ block: 'start' }); } };
    });
    const clearClub = $('#btn-clear-club-filters');
    if (clearClub) clearClub.onclick = () => { tbl('club').colFilters = {}; render(); };
    const moveNotes = $('#btn-move-club-notes');
    if (moveNotes) moveNotes.onclick = () => moveClubNotes(moveNotes);
    const clearLeads = $('#btn-clear-lead-filters');
    if (clearLeads) clearLeads.onclick = () => { tbl('leads').colFilters = {}; render(); };

    const monthSel = $('#roster-month');
    if (monthSel) monthSel.onchange = () => { state.rosterMonth = monthSel.value; tbl('roster').colFilters = {}; tbl('roster').limit = tbl('roster').initial; render(); };
    const rosterClear = $('#btn-clear-roster-filters');
    if (rosterClear) rosterClear.onclick = () => { tbl('roster').colFilters = {}; render(); };
    const rosterCsv = $('#btn-roster-csv');
    if (rosterCsv) rosterCsv.onclick = () => {
      const keys = ['coach', 'firstName', 'joined', 'validUntil', 'sessionsTotal', 'sessionsCarried', 'sessionsThisMonth', 'sessionsLeft', 'payment', 'registration', 'segmentLabel', 'lessonType'];
      const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const lines = [['담당강사', '회원명', '등록일자', '유효기간', '등록회수', '총 잔여세션', '당월 진행', '잔여 세션', '결제 금액', '등록분류', '회원구분', '레슨구분'].join(',')]
        .concat(rosterCache[state.rosterMonth].rows.map((c) => keys.map((k) => cell(c[k])).join(',')));
      download(`members-${state.rosterMonth}.csv`, '﻿' + lines.join('\n'), 'text/csv');
    };
    const csv = $('#btn-csv');
    if (csv) csv.onclick = () => downloadCSV();
    const sheetBtn = $('#btn-sheet');
    if (sheetBtn) sheetBtn.onclick = () => openSheetSettings(0);
    const syncBtn = $('#btn-sync');
    if (syncBtn) syncBtn.onclick = () => syncFromSheet(syncBtn);
    const syncLeads = $('#btn-sync-leads');
    if (syncLeads) syncLeads.onclick = () => syncFromSheet(syncLeads);
    const phonesBtn = $('#btn-copy-phones');
    if (phonesBtn) phonesBtn.onclick = () => copyPhones(phonesBtn);
    const importBtn = $('#btn-import-inquiries');
    if (importBtn) importBtn.onclick = () => importInquiries(importBtn);
    const smsBtn = $('#btn-smslog');
    if (smsBtn) smsBtn.onclick = () => showSmsLog(smsBtn);
  }

  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (!b) return;
    state.view = b.dataset.view; state.q = ''; state.filter = '';
    location.hash = state.view;
    render();
  });

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function downloadCSV() {
    const keys = schemas.customers.fields.map((f) => f.k).concat(['lastContact', 'id']);
    const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [keys.join(',')].concat(Store.list('customers').map((c) => keys.map((k) => cell(c[k])).join(',')));
    download(`customers-${today()}.csv`, lines.join('\n'), 'text/csv');
  }
  $('#btn-export').onclick = () => download(`wellperion-squash-${today()}.json`, Store.exportJSON(), 'application/json');
  $('#file-import').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm('Importing replaces all current data in this browser. Continue?')) { e.target.value = ''; return; }
    try { Store.importJSON(await file.text()); render(); alert('Import complete.'); }
    catch (err) { alert('Import failed: ' + err.message); }
    e.target.value = '';
  };

  // ---------- Cloud copy of the app data (APP_STATE tab, AppState.gs) ----------
  // Every real write to the store schedules an upload of the whole dataset (gzip+base64,
  // tokens stripped) ~20 s later; login into an empty browser downloads it first. The
  // sheet keeps one version; `known` = the version this browser last saw, so two
  // computers cannot silently overwrite each other (conflict → the indicator offers to load).
  const CLOUD_KEY = 'wellperion-squash.cloud';
  const cloudMeta = (() => { try { return JSON.parse(localStorage.getItem(CLOUD_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  const setCloudMeta = (patch) => { Object.assign(cloudMeta, patch); try { localStorage.setItem(CLOUD_KEY, JSON.stringify(cloudMeta)); } catch (e) { /* ignore */ } };
  const cloud = { timer: null, busy: false, pending: false, quiet: false, onClick: null };
  const hhmm = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function cloudStatus(text, kind, onClick) {
    const el = $('#cloud-status'); if (!el) return;
    cloud.onClick = onClick || null;
    el.textContent = text ? '☁ ' + text : ''; el.className = 'cloud ' + (kind || ''); el.style.cursor = onClick ? 'pointer' : 'default';
    el.title = onClick ? '클릭' : '앱 데이터는 시트(APP_STATE 탭)에도 자동 저장되어 다른 컴퓨터에서 로그인하면 그대로 이어집니다';
  }
  { const el = $('#cloud-status'); if (el) el.onclick = () => { if (cloud.onClick) cloud.onClick(); }; }
  function cloudSource() {
    const srcs = Store.settings().sheet.sources || [];
    return srcs.find((x) => x.token && /script\.google\.com\/macros\//.test(x.url || '')) || null;
  }
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  async function packState() {
    const data = JSON.parse(Store.exportJSON(true));
    for (const s of (data.settings && data.settings.sheet && data.settings.sheet.sources) || []) delete s.token; // never store the token in the sheet
    const json = JSON.stringify(data);
    if (!window.CompressionStream) return 'json:' + json;
    const cs = new CompressionStream('gzip'); const w = cs.writable.getWriter(); w.write(new TextEncoder().encode(json)); w.close();
    return 'gz64:' + b64(new Uint8Array(await new Response(cs.readable).arrayBuffer()));
  }
  async function unpackState(str) {
    if (str.startsWith('json:')) return JSON.parse(str.slice(5));
    if (!str.startsWith('gz64:')) throw new Error('알 수 없는 스냅샷 형식');
    const bytes = Uint8Array.from(atob(str.slice(5)), (c) => c.charCodeAt(0));
    const ds = new DecompressionStream('gzip'); const w = ds.writable.getWriter(); w.write(bytes); w.close();
    return JSON.parse(await new Response(ds.readable).text());
  }
  function scheduleCloudSave() {
    if (cloud.quiet || !cloudSource()) return;
    clearTimeout(cloud.timer);
    cloudStatus('변경됨 · 20초 후 저장', 'dim');
    cloud.timer = setTimeout(() => cloudSave(), 20000);
  }
  async function cloudSave(force) {
    const src = cloudSource(); if (!src) return;
    if (cloud.busy) { cloud.pending = true; return; }
    cloud.busy = true; cloudStatus('저장 중…', 'dim');
    try {
      const data = await packState();
      const updatedAt = new Date().toISOString();
      const j = await cloudPost({ action: 'app-state', data, updatedAt, known: cloudMeta.updatedAt || '', force: !!force });
      if (j.conflict) {
        cloudStatus(`다른 컴퓨터의 데이터가 더 최신 (${hhmm(j.updatedAt)}) — 클릭해서 처리`, 'warn', () => cloudConflict(j.updatedAt));
      } else {
        setCloudMeta({ updatedAt: j.updatedAt, savedAt: updatedAt });
        cloudStatus(`저장됨 ${hhmm(updatedAt)}`, 'ok');
      }
    } catch (err) {
      console.warn('cloud save failed', err);
      cloudStatus('저장 실패 — 클릭해서 다시 시도', 'warn', () => cloudSave());
    } finally {
      cloud.busy = false;
      if (cloud.pending) { cloud.pending = false; scheduleCloudSave(); }
    }
  }
  function cloudConflict(serverAt) {
    const load = confirm(`시트에 다른 컴퓨터에서 저장한 더 최신 앱 데이터가 있습니다 (${hhmm(serverAt)}).\n\n확인 = 그 데이터를 불러옵니다 (이 브라우저의 변경은 사라짐)\n취소 = 이 브라우저의 데이터로 시트를 덮어씁니다`);
    if (load) cloudLoad({ replace: true }); else cloudSave(true);
  }
  async function cloudGet(params) {
    const src = cloudSource(); if (!src) throw new Error('no source');
    const u = new URL(src.url.split('?')[0]); u.searchParams.set('token', tokenFor(src.url, src.token));
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    const res = await fetch(u.toString(), { redirect: 'follow' });
    const j = JSON.parse(await res.text());
    if (j.ok === false || j.error) throw new Error(j.error || 'unknown error');
    return j;
  }
  async function cloudPost(body) {
    const src = cloudSource(); if (!src) throw new Error('no source');
    body.token = tokenFor(src.url, src.token);
    const res = await fetch(src.url.split('?')[0], { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
    const text = await res.text();
    let j; try { j = JSON.parse(text); } catch (e) { throw new Error(/doPost/.test(text) ? 'Apps Script에 doPost가 없습니다 (Code.gs / AppState.gs 배포 필요)' : `응답 오류 (${res.status})`); }
    if (!j.ok && !j.conflict) throw new Error(j.error || 'unknown error');
    return j;
  }
  // Download the sheet's snapshot into this browser. Returns true when data was loaded.
  async function cloudLoad(opts = {}) {
    if (!cloudSource()) return false;
    cloud.quiet = true; cloudStatus('불러오는 중…', 'dim');
    try {
      const j = await cloudGet({ action: 'app-state' });
      if (j.empty || !j.data) { cloudStatus('', ''); return false; }
      const data = await unpackState(j.data);
      // Keep this browser's tokens (they are not in the snapshot).
      const tokens = new Map((Store.settings().sheet.sources || []).map((s) => [String(s.url || '').split('?')[0], s.token]).filter(([, t]) => t));
      const anyToken = Array.from(tokens.values())[0] || '';
      for (const s of (data.settings && data.settings.sheet && data.settings.sheet.sources) || []) if (!s.token) s.token = tokens.get(String(s.url || '').split('?')[0]) || anyToken;
      Store.importJSON(data, { silent: true });
      setCloudMeta({ updatedAt: j.updatedAt, loadedAt: new Date().toISOString() });
      cloudStatus(`불러옴 ${hhmm(j.updatedAt)}`, 'ok');
      if (opts.replace) render();
      return true;
    } catch (err) {
      console.warn('cloud load failed', err);
      cloudStatus('불러오기 실패 — 클릭해서 다시 시도', 'warn', () => cloudLoad(opts));
      return false;
    } finally { cloud.quiet = false; }
  }
  // Returning browser: is there a newer snapshot from another computer?
  async function cloudCheck() {
    if (!cloudSource()) return;
    try {
      const j = await cloudGet({ action: 'app-state', meta: '1' });
      if (j.empty) { if (Store.list('customers').length) scheduleCloudSave(); return; } // first computer with this version: seed the sheet
      if (j.updatedAt && j.updatedAt !== cloudMeta.updatedAt) cloudStatus(`다른 컴퓨터의 데이터 (${hhmm(j.updatedAt)}) — 클릭해서 처리`, 'warn', () => cloudConflict(j.updatedAt));
      else cloudStatus(cloudMeta.savedAt ? `저장됨 ${hhmm(cloudMeta.savedAt)}` : `동기화됨 ${hhmm(j.updatedAt)}`, 'ok');
    } catch (err) { console.warn('cloud check failed', err); }
  }
  Store.onChange(scheduleCloudSave);

  // ---------- Login / logout ----------
  // The app holds no data until it has the sheet token. On GitHub Pages (or any fresh
  // browser) the admin password is exchanged for the token via the Apps Script.
  const hasToken = () => (Store.settings().sheet.sources || []).some((s) => s.token);
  { const b = document.querySelector('.brand'); if (b && window.WS_CONFIG) b.title = 'backend: ' + window.WS_CONFIG.version; }
  async function login(key) {
    const u = new URL(Defaults.EXEC_URL); u.searchParams.set('action', 'app-login'); u.searchParams.set('key', key);
    const res = await fetch(u.toString(), { redirect: 'follow' });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'login failed');
    if (!j.token) throw new Error('No data token configured on the Apps Script (run setToken).');
    const existing = Store.settings().sheet.sources || [];
    const list = Array.isArray(j.sources) && j.sources.length ? j.sources : Defaults.sources; // server-provided (Config.gs) or fallback
    const sources = existing.length ? existing.map((s) => Object.assign({}, s, { token: j.token }))
      : list.map((s, i) => Object.assign({ id: Date.now().toString(36) + i, mapping: {} }, s, { token: j.token }));
    Store.setSheetSettings({ sources, columns: Store.settings().sheet.columns || Defaults.columns });
  }
  // First sync after login: guess each source's column mapping from the live headers.
  async function mapAllSources() {
    const sources = (Store.settings().sheet.sources || []).slice();
    for (const src of sources) {
      // Re-guess when the saved mapping cannot identify a person; Sync refuses such a source.
      if (hasIdentity(src.mapping)) continue;
      try {
        const { headers } = Sheets.toTable(await Sheets.fetchCSV(src.url, tokenFor(src.url, src.token)));
        src.mapping = Sheets.guessMapping(headers);
        if (src.kind === 'leads' || src.kind === 'clubdb') delete src.mapping.segment;
        if (src.kind === 'clubdb') delete src.mapping.coach;
      } catch (e) { console.warn('mapping failed for', src.name, e.message); }
    }
    Store.setSheetSettings({ sources });
  }
  const loginDlg = $('#login');
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#login-btn'), err = $('#login-err'); btn.disabled = true; btn.textContent = '확인 중…'; err.hidden = true;
    try {
      const fresh = !Store.list('customers').length;
      cloud.quiet = true; // the login write must not upload an empty dataset
      try { await login($('#login-key').value.trim()); } finally { cloud.quiet = false; }
      loginDlg.close();
      state.view = 'customers'; location.hash = '#customers'; render(); // Members has the Sync button and shows progress
      const restored = fresh && await cloudLoad({ replace: true }); // settings + data from the sheet
      if (!restored) await mapAllSources();
      await syncFromSheet($('#btn-sync') || { textContent: '', disabled: false });
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    btn.disabled = false; btn.textContent = '입장 · Sign in';
  });
  $('#btn-logout').onclick = () => {
    if (!confirm('이 브라우저의 모든 데이터와 접근 토큰을 삭제하고 로그아웃할까요?\nThis removes all data and the access token from this browser.')) return;
    clearTimeout(cloud.timer); cloud.quiet = true;
    try { localStorage.removeItem('wellperion-squash.v1'); localStorage.removeItem(CLOUD_KEY); } catch (e) { /* ignore */ }
    location.reload();
  };

  // Restore view from hash, then render.
  const h = location.hash.slice(1);
  if (views[h]) state.view = h;
  clubContactsToCalls().then((n) => { if (n) render(); });
  render();
  if (!hasToken()) { loginDlg.showModal(); setTimeout(() => $('#login-key').focus(), 50); }
  else openRefresh();
  // Every page open: re-read the inquiry sheets into 문의-주니어/시니어, then Sync everything (owner, 2026-10-12).
  async function openRefresh() {
    await cloudCheck();
    const bar = syncProgress(null);
    bar.show(null, '새 문의 불러오는 중… (최대 1분)');
    try { await rebuildInquiries(); } catch (err) { console.warn('inquiry import failed', err); }
    finally { bar.done(); }
    await syncFromSheet($('#btn-sync') || { textContent: '', disabled: false });
  }
})();
