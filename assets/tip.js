// FridaySnack — "buy us a snack" (KakaoPay). Every [data-tip] link already points at the
// KakaoPay code link, so it works without JS. On phones we let the link open; on other
// devices we show a small receipt-style dialog with the QR (/assets/tip-qr.svg) to scan.
// The link carries a KakaoPay code, not a bank account number. Change it in every [data-tip] href.
(function () {
  var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var dialog = null;

  function lang() {
    var l = document.documentElement.getAttribute('data-lang') || document.documentElement.lang || 'ko';
    return l.indexOf('en') === 0 ? 'en' : 'ko';
  }

  var TEXT = {
    ko: { t: '간식 사주기', s: '휴대폰 카메라로 QR을 찍으면 카카오페이 송금 화면이 열려요.',
      n: '금액은 마음대로! 받은 간식값은 다음 앱을 굽는 데 씁니다. 지금은 카카오페이로만 받을 수 있어요.',
      o: '이 기기에서 열기', c: '닫기', a: '카카오페이 송금 QR 코드' },
    en: { t: 'Buy us a snack', s: 'Scan the QR with your phone camera to open KakaoPay.',
      n: 'Any amount is lovely. Every snack goes into baking the next app. KakaoPay (Korea) only for now.',
      o: 'Open on this device', c: 'Close', a: 'KakaoPay QR code' },
  };

  function build(href) {
    var x = TEXT[lang()];
    dialog = document.createElement('dialog');
    dialog.className = 'tip-dialog';
    dialog.setAttribute('aria-labelledby', 'tip-title');
    dialog.innerHTML =
      '<div class="tip-card">' +
      '<p class="tip-eyebrow">FRIDAYSNACK · SNACK FUND</p>' +
      '<h2 id="tip-title">' + x.t + ' 🍪</h2>' +
      '<img src="/assets/tip-qr.svg" width="220" height="220" alt="' + x.a + '">' +
      '<p>' + x.s + '</p>' +
      '<p class="tip-note">' + x.n + '</p>' +
      '<p class="tip-actions"><a class="tip-open" target="_blank" rel="noopener"></a>' +
      '<button type="button" class="tip-close">' + x.c + '</button></p>' +
      '</div>';
    var open = dialog.querySelector('.tip-open');
    open.href = href;
    open.textContent = x.o + ' →';
    dialog.querySelector('.tip-close').addEventListener('click', function () { dialog.close(); });
    // Click on the backdrop (outside the card) closes too.
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    document.body.appendChild(dialog);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-tip]');
    if (!a || touch) return; // phones: follow the link to KakaoPay
    if (typeof HTMLDialogElement !== 'function') return;
    e.preventDefault();
    if (!dialog) build(a.href);
    dialog.showModal();
  });
})();
