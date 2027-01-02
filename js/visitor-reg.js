/* Zero Cube — first-time Visitor Registration.
   Shows a Google Forms–style modal on the first visit. Returning visitors are not
   prompted again once they submit or dismiss (localStorage key: zc_visitor_reg).
   A footer "Visitor Registration" control reopens the form later.

   VISITOR_ENDPOINT: paste a Google Form / Apps Script / webhook URL here, matching
   the waitlist.js pattern (plain-text JSON POST). Leave "" until a Sheet is ready.
   Example Apps Script Web App URL: https://script.google.com/macros/s/XXXX/exec
   When no endpoint is configured, the submission is stored in localStorage and a
   confirmation message is shown. No network call is made, so the console stays clean. */
(function(){
"use strict";
var VISITOR_ENDPOINT = ""; /* Plug in a Google Sheet / Apps Script / webhook URL here. */
var STORE_KEY = "zc_visitor_reg";
var TYPES = ["Member","Educator / School","Startup / MSME","NPO / Community","Corporate / Partner","General Visitor"];
var ROOT = (function(){
  var l = document.querySelector('link[rel=stylesheet][href$="css/style.css"]');
  return l ? l.getAttribute("href").replace("css/style.css","") : "";
})();
var overlay = null;

function readState(){
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch(e){ return null; }
}
function writeState(obj){
  try { localStorage.setItem(STORE_KEY, JSON.stringify(obj)); } catch(e){}
}
function esc(s){
  return String(s==null?"":s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}

function build(){
  if(overlay) return overlay;
  overlay = document.createElement("div");
  overlay.className = "vr-overlay";
  overlay.id = "vrOverlay";
  overlay.hidden = true;
  overlay.setAttribute("role","dialog");
  overlay.setAttribute("aria-modal","true");
  overlay.setAttribute("aria-labelledby","vrTitle");
  overlay.innerHTML =
    '<div class="vr-card">'+
      '<div class="vr-banner" aria-hidden="true"></div>'+
      '<div class="vr-head">'+
        '<h2 id="vrTitle">Visitor Registration</h2>'+
        '<p>Welcome to Zero Cube. Please share a few details so we know who is visiting. This is not a membership application and no payment is taken.</p>'+
      '</div>'+
      '<form class="vr-form" id="vrForm" novalidate>'+
        '<div class="vr-row"><label for="vrName">Full Name *</label><input id="vrName" name="name" required maxlength="80" autocomplete="name"></div>'+
        '<div class="vr-row"><label for="vrEmail">Email *</label><input id="vrEmail" name="email" type="email" required maxlength="120" autocomplete="email"></div>'+
        '<div class="vr-row"><label for="vrPhone">Phone / WhatsApp <span>(optional)</span></label><input id="vrPhone" name="phone" type="tel" maxlength="20" inputmode="tel" autocomplete="tel"></div>'+
        '<div class="vr-row"><label for="vrOrg">Organisation / City *</label><input id="vrOrg" name="org" required maxlength="120" autocomplete="organization"></div>'+
        '<div class="vr-row"><label for="vrType">Visitor Type *</label><select id="vrType" name="type" required><option value="">Choose one…</option>'+
          TYPES.map(function(t){ return '<option>'+esc(t)+'</option>'; }).join("")+
        '</select></div>'+
        '<input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">'+
        '<div class="vr-actions">'+
          '<button class="btn btn-donate" type="submit">Submit</button>'+
          '<button class="btn btn-ghost" type="button" id="vrSkip">Not now</button>'+
        '</div>'+
        '<p class="vr-status" id="vrStatus" role="status" aria-live="polite"></p>'+
      '</form>'+
    '</div>';
  document.body.appendChild(overlay);
  overlay.addEventListener("click", function(e){ if(e.target===overlay) dismiss(); });
  overlay.querySelector("#vrSkip").addEventListener("click", dismiss);
  overlay.querySelector("#vrForm").addEventListener("submit", submit);
  document.addEventListener("keydown", function(e){
    if(e.key==="Escape" && overlay && !overlay.hidden) dismiss();
  });
  return overlay;
}

function openForm(){
  build();
  overlay.hidden = false;
  document.body.style.overflow = "hidden";
  setTimeout(function(){ var n=document.getElementById("vrName"); if(n) n.focus(); }, 30);
}
function closeForm(){
  if(!overlay) return;
  overlay.hidden = true;
  document.body.style.overflow = "";
}
function dismiss(){
  var st = readState() || {};
  if(!st.submitted) writeState({dismissed:true, at: Date.now()});
  closeForm();
}
function msg(text, cls){
  var el = document.getElementById("vrStatus");
  if(!el) return;
  el.className = "vr-status"+(cls?" "+cls:"");
  el.textContent = text;
}

function submit(e){
  e.preventDefault();
  var f = e.target;
  if(f.website && f.website.value) return;
  var d = {
    name: f.name.value.trim(),
    email: f.email.value.trim(),
    phone: f.phone.value.trim(),
    org: f.org.value.trim(),
    type: f.type.value,
    page: location.pathname,
    at: new Date().toISOString()
  };
  if(!d.name){ msg("Please enter your full name.","err"); f.name.focus(); return; }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)){ msg("Please enter a valid email address.","err"); f.email.focus(); return; }
  if(!d.org){ msg("Please enter your organisation or city.","err"); f.org.focus(); return; }
  if(!d.type){ msg("Please choose a visitor type.","err"); f.type.focus(); return; }

  var btn = f.querySelector('button[type=submit]');
  function done(){
    writeState({submitted:true, dismissed:true, visitor:d, at: Date.now()});
    msg("Thank you, "+d.name.split(" ")[0]+". Your visitor registration is saved.","ok");
    f.reset();
    setTimeout(closeForm, 1400);
  }

  if(VISITOR_ENDPOINT){
    btn.disabled = true;
    msg("Sending…");
    fetch(VISITOR_ENDPOINT, {
      method: "POST",
      headers: {"Content-Type":"text/plain;charset=utf-8"},
      body: JSON.stringify({action:"visitor", name:d.name, email:d.email, phone:d.phone, org:d.org, type:d.type, page:d.page})
    }).then(function(r){ return r.json().catch(function(){ return {ok:true}; }); })
      .then(function(j){
        btn.disabled = false;
        if(j && j.ok === false){ msg(j.error || "Something went wrong. Please try again.","err"); return; }
        done();
      }, function(){
        btn.disabled = false;
        /* Network failure: keep a local copy so the visit is not lost. */
        try {
          var prev = JSON.parse(localStorage.getItem("zc_visitor_reg_queue") || "[]");
          prev.push(d);
          localStorage.setItem("zc_visitor_reg_queue", JSON.stringify(prev));
        } catch(err){}
        done();
      });
    return;
  }

  try {
    var q = JSON.parse(localStorage.getItem("zc_visitor_reg_queue") || "[]");
    q.push(d);
    localStorage.setItem("zc_visitor_reg_queue", JSON.stringify(q));
  } catch(err){}
  done();
}

function addFooterLink(){
  var legal = document.querySelector("footer .legal p:last-of-type") || document.querySelector("footer p:last-of-type");
  if(!legal || document.getElementById("vrFooterOpen")) return;
  var btn = document.createElement("button");
  btn.type = "button";
  btn.id = "vrFooterOpen";
  btn.className = "vr-footlink";
  btn.textContent = "Visitor Registration";
  btn.addEventListener("click", function(){ openForm(); });
  legal.appendChild(document.createTextNode(" · "));
  legal.appendChild(btn);
}

function boot(){
  addFooterLink();
  var st = readState();
  if(st && (st.submitted || st.dismissed)) return;
  /* Skip automatic prompt on tiny utility pages with no main chrome. */
  if(!document.getElementById("nav") && !document.querySelector("footer")) return;
  openForm();
}

window.ZCVisitorReg = { open: openForm, close: closeForm, endpoint: function(){ return VISITOR_ENDPOINT; } };
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
})();
