const form = document.querySelector('#leadForm');
const result = document.querySelector('#formResult');
const FORM_ENDPOINT = 'https://formsubmit.co/ajax/trendventureshopping@gmail.com';
document.querySelector('#year').textContent = new Date().getFullYear();

function localScoreLead(data) {
  let score = 0;
  if (data.website) score += 1;
  if (data.email) score += 1;
  if (/quote|follow|intake|schedule|faq/i.test(data.repeatTask || '')) score += 2;
  if ((data.bottleneck || '').length > 60) score += 2;
  if (/phone|website|google|referral|facebook|email/i.test(data.leadSource || '')) score += 1;
  if (/call/i.test(data.nextStep || '')) score += 1;
  if (/contractor|plumb|hvac|roof|restoration|clinic|real estate|coach|agency/i.test((data.type || '') + ' ' + (data.business || ''))) score += 2;
  return Math.min(10, score);
}

function mailtoFor(data, score, route) {
  const subject = encodeURIComponent(`AI Workflow Checkup - ${data.business}`);
  const body = encodeURIComponent(`Name: ${data.name}\nBusiness: ${data.business}\nWebsite: ${data.website}\nEmail: ${data.email}\nPhone: ${data.phone}\nBusiness type: ${data.type}\nRepeats most: ${data.repeatTask}\nLead source: ${data.leadSource}\nBottleneck: ${data.bottleneck}\nPreferred next step: ${data.nextStep}\nLead score: ${score}/10\nRoute: ${route}`);
  return `mailto:trendventureshopping@gmail.com?subject=${subject}&body=${body}`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  result.classList.add('show');
  result.textContent = 'Submitting workflow checkup request...';

  let score = localScoreLead(data);
  let route = score >= 7 || /call/i.test(data.nextStep || '')
    ? 'Qualified: prepare Desmond review and possible Johnny handoff.'
    : 'Intake-first: send one-page example or workflow checkup before a call.';
  let savedToServer = false;
  let sentToEmail = false;
  let fallbackReason = '';

  try {
    const response = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) throw new Error(json.missing ? `Missing: ${json.missing.join(', ')}` : 'Local API submission failed');
    score = json.lead_score;
    route = json.route;
    savedToServer = true;
  } catch (localError) {
    fallbackReason = String(localError.message || localError);
  }

  if (!savedToServer) {
    try {
      const formPayload = new FormData();
      Object.entries(data).forEach(([key, value]) => formPayload.append(key, value));
      formPayload.append('lead_score', `${score}/10`);
      formPayload.append('route', route);
      formPayload.append('_subject', `AI Workflow Checkup - ${data.business}`);
      formPayload.append('_template', 'table');
      formPayload.append('_captcha', 'false');

      const response = await fetch(FORM_ENDPOINT, {
        method: 'POST',
        headers: { 'Accept': 'application/json' },
        body: formPayload,
      });
      if (!response.ok) throw new Error(`Form endpoint returned ${response.status}`);
      sentToEmail = true;
    } catch (formError) {
      fallbackReason = `${fallbackReason}; ${String(formError.message || formError)}`;
      const leads = JSON.parse(localStorage.getItem('desmond_ai_leads') || '[]');
      leads.push({ ...data, submittedAt: new Date().toISOString(), leadScore: score, recommendedRoute: route, fallbackReason });
      localStorage.setItem('desmond_ai_leads', JSON.stringify(leads));
    }
  }

  const mailto = mailtoFor(data, score, route);
  const savedMessage = savedToServer
    ? 'Checkup request saved.'
    : sentToEmail
      ? 'Checkup request sent.'
      : 'Checkup request captured in this browser.';
  const fallbackLink = savedToServer || sentToEmail ? '' : `<br><a href="${mailto}">Open email draft to send this intake</a>`;
  result.innerHTML = `<strong>${savedMessage}</strong><br>Lead score: ${score}/10. ${route}${fallbackLink}`;
  form.reset();
});
