const nodemailer = require('nodemailer');

let transporter = null;
if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

// Wysyła e-mail. Bez konfiguracji SMTP tylko wypisuje go w konsoli (tryb deweloperski).
async function sendMail(to, subject, text) {
  if (!transporter) {
    console.log(`\n[MAIL – tryb testowy] do: ${to}\ntemat: ${subject}\n${text}\n`);
    return;
  }
  try {
    await transporter.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
  } catch (err) {
    console.error('Nie udało się wysłać maila do', to, '-', err.message);
  }
}

module.exports = { sendMail };
