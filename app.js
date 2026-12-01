const recipientInput = document.querySelector('#recipients');
const messageInput = document.querySelector('#message');
const prepareButton = document.querySelector('#prepare');
const queueSection = document.querySelector('#queue-section');
const queueList = document.querySelector('#queue-list');
const errorBox = document.querySelector('#list-error');
const queueTitle = document.querySelector('#queue-title');
const charCount = document.querySelector('#char-count');
const shareNotice = document.querySelector('#share-notice');
let flyerFile = null;
let contacts = [];

fetch('encuesta-satisfaccion.png')
  .then(response => { if (!response.ok) throw new Error('No se pudo cargar el volante'); return response.blob(); })
  .then(blob => { flyerFile = new File([blob], 'encuesta-satisfaccion.png', { type: blob.type || 'image/png' }); })
  .catch(() => { flyerFile = null; });

function updateCount() {
  charCount.textContent = messageInput.value.length + ' caracteres';
}
messageInput.addEventListener('input', updateCount);
updateCount();

function readContacts() {
  const rows = recipientInput.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const parsed = [];
  const errors = [];
  const seen = new Set();
  rows.forEach((row, index) => {
    const parts = row.split(/[,;\t]/).map(s => s.trim()).filter(Boolean);
    const emailIndex = parts.findIndex(part => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part));
    const email = emailIndex >= 0 ? parts[emailIndex] : '';
    const phoneCandidates = parts.map((part, i) => ({ part, i, digits: part.replace(/\D/g, '') }))
      .filter(item => item.i !== emailIndex && /^[+\d\s().-]+$/.test(item.part) && item.digits.length > 0);
    const validPhone = phoneCandidates.find(item => item.digits.length >= 8 && item.digits.length <= 15);
    const phone = validPhone ? validPhone.digits : '';
    let invalid = false;
    if (phoneCandidates.length && !validPhone) {
      errors.push('Línea ' + (index + 1) + ': el teléfono debe tener entre 8 y 15 dígitos con código de país.');
      invalid = true;
    }
    if (!email && parts.some(part => part.includes('@'))) {
      errors.push('Línea ' + (index + 1) + ': revisa el formato del correo electrónico.');
      invalid = true;
    }
    if (invalid && !email && !phone) return;
    if (!phone && !email) {
      errors.push('Línea ' + (index + 1) + ': agrega un teléfono válido o un correo electrónico.');
      return;
    }
    const excluded = new Set();
    if (emailIndex >= 0) excluded.add(emailIndex);
    if (validPhone) excluded.add(validPhone.i);
    const name = parts.filter((_, i) => !excluded.has(i)).join(' ').trim();
    const key = phone + '|' + email.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parsed.push({ name: name || 'Contacto ' + (parsed.length + 1), phone, email, sent: false });
  });
  return { parsed, errors };
}

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
}

function renderQueue() {
  queueList.innerHTML = contacts.map((contact, index) => {
    const first = escapeHtml(contact.name.trim().charAt(0).toUpperCase() || 'C');
    const name = escapeHtml(contact.name);
    const details = [contact.phone ? '+' + contact.phone : '', contact.email || ''].filter(Boolean).map(escapeHtml).join(' · ');
    const message = messageInput.value.replaceAll('{nombre}', contact.name.startsWith('Contacto ') ? '' : contact.name).trim();
    const whatsappUrl = contact.phone ? 'https://wa.me/' + contact.phone + '?text=' + encodeURIComponent(message) : '';
    const emailUrl = contact.email ? 'mailto:' + encodeURIComponent(contact.email).replace('%40', '@') + '?subject=' + encodeURIComponent('Encuesta de satisfacción | Distribuciones Santa Cruz') + '&body=' + encodeURIComponent(message) : '';
    const whatsappButton = whatsappUrl ? '<a class="whatsapp-button" href="' + whatsappUrl + '" target="_blank" rel="noopener noreferrer" aria-label="Abrir WhatsApp para ' + name + '" data-index="' + index + '"><span class="wa-symbol">◉</span> WhatsApp + imagen</a>' : '';
    const emailButton = emailUrl ? '<a class="email-button" href="' + emailUrl + '" aria-label="Preparar correo para ' + name + '"><span class="email-symbol">✉</span> Correo</a>' : '';
    return '<article class="queue-item' + (contact.sent ? ' is-sent' : '') + '">' +
      '<div class="contact-info"><div class="contact-avatar">' + first + '</div><div><div class="contact-name">' + name + '</div><div class="contact-number">' + details + '</div></div></div>' +
      '<div class="item-actions">' + whatsappButton + emailButton +
      '<button class="sent-button" type="button" data-index="' + index + '" aria-pressed="' + contact.sent + '">' + (contact.sent ? '✓ Enviado' : 'Marcar enviado') + '</button></div></article>';
  }).join('');
  const complete = contacts.filter(c => c.sent).length;
  queueTitle.textContent = 'Destinatarios · ' + complete + ' / ' + contacts.length + ' enviados';
}

prepareButton.addEventListener('click', () => {
  const { parsed, errors } = readContacts();
  if (!parsed.length) {
    errorBox.textContent = errors[0] || 'Agrega un teléfono o un correo electrónico.';
    errorBox.hidden = false;
    return;
  }
  contacts = parsed;
  errorBox.hidden = true;
  queueSection.hidden = false;
  renderQueue();
  queueSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (errors.length) {
    errorBox.textContent = errors.length + ' línea(s) omitida(s). ' + errors[0];
    errorBox.hidden = false;
  }
});

queueList.addEventListener('click', event => {
  const whatsappLink = event.target.closest('.whatsapp-button');
  if (whatsappLink) {
    const contact = contacts[Number(whatsappLink.dataset.index)];
    if (flyerFile && navigator.share && navigator.canShare && navigator.canShare({ files: [flyerFile] })) {
      event.preventDefault();
      const message = messageInput.value.replaceAll('{nombre}', contact.name.startsWith('Contacto ') ? '' : contact.name).trim();
      shareNotice.hidden = true;
      navigator.share({ files: [flyerFile], text: message, title: 'Encuesta de satisfacción' }).catch(error => {
        if (error.name !== 'AbortError') {
          shareNotice.textContent = 'No se pudo abrir el menú para compartir. Intenta de nuevo o adjunta el volante manualmente en el chat.';
          shareNotice.hidden = false;
        }
      });
      return;
    }
    shareNotice.textContent = 'Este navegador no permite compartir la imagen directamente. Se abrirá el chat con el texto; adjunta el volante descargado antes de enviar.';
    shareNotice.hidden = false;
    return;
  }
  const button = event.target.closest('.sent-button');
  if (!button) return;
  const index = Number(button.dataset.index);
  contacts[index].sent = !contacts[index].sent;
  renderQueue();
});

messageInput.addEventListener('input', () => {
  if (contacts.length) renderQueue();
});

document.querySelector('#clear-queue').addEventListener('click', () => {
  contacts = [];
  recipientInput.value = '';
  queueSection.hidden = true;
  errorBox.hidden = true;
  recipientInput.focus();
});
