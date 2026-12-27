/* 古いブラウザで開いたとき。ここだけは、古い書き方で書いてある (新しい書き方だと、この案内も出せない) */
window.onload = function () {
  if (window.MO && MO.up) return;
  var p = document.createElement('p'); p.innerHTML = 'お使いのブラウザでは動きませんでした。<br>ブラウザを新しくするか、Chrome か Safari で開いてください。<br>' + location.host;
  p.style.cssText = 'position:fixed;left:16px;right:16px;top:30%;margin:0;padding:20px;border-radius:14px;background:#17161a;color:#fff;font-size:16px;line-height:1.8;text-align:center;z-index:9'; document.body.appendChild(p);
};
