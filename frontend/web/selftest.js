// Management endpoint resolves the key ID and exercises the active /v1 routes.
// Never read the key editor's secret fields or retry a billable operation.
function createKernelSelftest(onBusy) {
  const root = document.getElementById('kernelSelftest');
  const get = name => document.getElementById('kernelTest' + name);
  const realm = get('Realm'), model = get('Model'), key = get('Key');
  const button = get('Run'), status = get('Status'), list = get('Checks');
  const words = {
    title:['内核自检','核心自我檢測','Engine self-test','Tự kiểm tra nhân'],
    scope:['Chat · Responses · Messages · 流式响应 · SQLite','Chat · Responses · Messages · 串流回應 · SQLite','Chat · Responses · Messages · Streaming · SQLite','Chat · Responses · Messages · Phản hồi theo luồng · SQLite'],
    warning:['将通过当前内核发送最多 4 次真实 /v1 请求，可能扣费并消耗所选密钥的额度。','將透過目前的核心傳送最多 4 次實際 /v1 請求，可能產生費用並消耗所選金鑰的額度。','This sends up to 4 live /v1 requests through the active engine. Charges may apply and requests count toward the selected key’s quota.','Sẽ gửi tối đa 4 yêu cầu /v1 thật qua nhân hiện tại. Thao tác có thể phát sinh chi phí và dùng hạn mức của khóa đã chọn.'],
    realm:['出口','出口','Region','Cổng ra'], intl:['国际版','國際版','Global','Quốc tế'], cn:['国内版','中國大陸版','China','Trung Quốc'],
    model:['模型 ID','模型 ID','Model ID','ID mô hình'], key:['API 密钥','API 金鑰','API key','Khóa API'],
    run:['运行自检','執行檢測','Run self-test','Chạy tự kiểm tra'], confirm:['确认运行自检？','確定執行檢測？','Run this self-test?','Chạy kiểm tra này?'],
    running:['正在自检…','正在檢測…','Testing…','Đang kiểm tra…'],
    empty:['没有适用于此出口的已启用密钥','此出口沒有已啟用的金鑰','No enabled key for this region','Không có khóa nào được bật cho cổng này'],
    pass:['通过','通過','Passed','Đạt'], fail:['失败','失敗','Failed','Thất bại'], skip:['已跳过','已略過','Skipped','Đã bỏ qua'],
    error:['未收到完整结果。请先查看用量账本，避免重复扣费。','未收到完整結果。請先查看用量帳本，以免重複扣費。','No complete result received. Check the usage ledger before running again to avoid duplicate charges.','Chưa nhận đủ kết quả. Kiểm tra sổ sử dụng trước khi chạy lại để tránh bị tính phí hai lần.'],
    disabled:['未启用','未啟用','Disabled','Chưa bật'],
    required:['需要启用 Go 独立内核（WB_GATEWAY_DEEP=1）','需啟用 Go 獨立核心（WB_GATEWAY_DEEP=1）','Enable the standalone Go engine (WB_GATEWAY_DEEP=1)','Cần bật nhân Go độc lập (WB_GATEWAY_DEEP=1)'],
    forbidden:['密钥不可用，请检查模型和出口权限。','金鑰無法使用，請檢查模型及出口權限。','Check the key’s model and region permissions.','Kiểm tra quyền dùng mô hình và cổng ra của khóa.'],
    stream:['流式响应','串流回應','Streaming','Phản hồi theo luồng']
  };
  function t(id) {
    const lang = window.WB_I18N?.current();
    return words[id][lang === 'vi' ? 3 : lang === 'en' ? 2 : lang === 'zh-Hant' ? 1 : 0];
  }
  let keys = [], blocked = true, busy = false, result = null, failed = false;
  if (document.documentElement.dataset.gatewayRealm === 'cn') realm.value = 'cn';

  function available() {
    return keys.filter(k => !k.realm || k.realm === realm.value);
  }
  function controls() {
    if (realm.disabled !== busy) realm.disabled = busy;
    model.disabled = busy;
    if (key.disabled !== (busy || !key.value)) key.disabled = busy || !key.value;
    button.disabled = busy || blocked || !model.value.trim() || !key.value;
    button.textContent = t(busy ? 'running' : 'run');
  }
  function updateKeys() {
    const selected = key.value;
    const options = available().map(k => new Option(k.name ? k.name + ' · ' + k.id : k.id, k.id));
    key.replaceChildren(...(options.length ? options : [new Option(t('empty'), '')]));
    if (options.some(o => o.value === selected)) key.value = selected;
    controls();
  }
  window.kernelSelftestKeys = (rows, launcher) => {
    keys = rows.filter(k => k.enabled !== false && k.id)
               .map(({id, name, realm}) => ({id, name, realm}));
    if (!rows.length && launcher) keys.push({id:"launcher"});
    if (!busy) updateKeys();
  };
  function text(tag, value) {
    const item = document.createElement(tag);
    item.textContent = value;
    return item;
  }
  function draw() {
    list.replaceChildren();
    list.hidden = !result;
    delete status.dataset.result;
    status.textContent = busy ? t('running') : failed ? t('error') : '';
    if (failed) status.dataset.result = 'fail';
    if (!result) return;
    const {reply, request} = result;
    const verdict = reply.ok ? 'pass' : 'fail';
    status.dataset.result = verdict;
    status.textContent = [t(verdict), reply.engine, t(request.realm), request.model, request.key_id].join(' · ');
    const names = new Map([['chat','Chat'],['responses','Responses'],['messages','Messages'],
                           ['stream',t('stream')],['streaming',t('stream')],['sqlite','SQLite']]);
    const details = new Map([['disabled',t('disabled')],['WB_GATEWAY_DEEP=1 required',t('required')],
                             ['403',t('forbidden')]]);
    for (const check of reply.checks) {
      const state = check.skipped ? 'skip' : check.ok ? 'pass' : 'fail';
      const row = document.createElement('li');
      const badge = text('span', t(state));
      badge.dataset.result = state;
      row.append(text('b', names.get(check.name.toLowerCase()) || check.name), badge,
                 text('time', Number.isFinite(check.ms) ? check.ms + ' ms' : '—'));
      if (check.detail) row.append(text('small', details.get(check.detail) || check.detail));
      list.append(row);
    }
  }
  function localize() {
    for (const item of root.querySelectorAll('[data-kt-text]')) item.textContent = t(item.dataset.ktText);
    if (!busy) updateKeys();
    controls();
    draw();
  }
  button.onclick = async () => {
    const request = {model:model.value.trim(), realm:realm.value, key_id:key.value};
    if (button.disabled || busy || !request.model || !available().some(k => k.id === request.key_id)) return;
    if (!confirm([t('warning'), t(request.realm) + ' · ' + request.model + ' · ' + request.key_id,
                  t('confirm')].join('\n\n'))) return;
    busy = true;
    result = null;
    failed = false;
    controls();
    onBusy(true);
    draw();
    try {
      const reply = await postJSON('/settings/gateway/selftest', request, {keepSessionOn401:true});
      if (typeof reply?.ok !== 'boolean' || typeof reply.engine !== 'string' ||
          !Array.isArray(reply.checks) || !reply.checks.length ||
          !reply.checks.every(c => typeof c?.name === 'string' && typeof c.ok === 'boolean')) {
        throw new Error('Incomplete self-test');
      }
      result = {reply, request};
    } catch {
      failed = true;
    } finally {
      busy = false;
      updateKeys();
      onBusy(false);
      draw();
    }
  };
  realm.onchange = updateKeys;
  model.oninput = controls;
  window.kernelSelftestKeys(window.API_KEY_ROWS || []);
  localize();
  new MutationObserver(localize).observe(document.documentElement, {attributes:true, attributeFilter:['data-lang']});
  return {block(value) { blocked = value; controls(); }};
}
