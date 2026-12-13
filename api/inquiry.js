const nodemailer = require("nodemailer");
const hits = {};
const clean = (v, m = 200) => String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, m);
const esc = s => s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const ip = String(req.headers["x-forwarded-for"] || "x").split(",")[0].trim();
  const now = Date.now();
  hits[ip] = (hits[ip] || []).filter(t => now - t < 3600000);
  if (hits[ip].length >= 5) return res.status(429).json({ ok: false, error: "Too many requests" });
  hits[ip].push(now);
  const b = req.body || {};
  const d = { name: clean(b.name,120), email: clean(b.email,160), phone: clean(b.phone,40), country: clean(b.country,80), service: clean(b.service,80), budget: clean(b.budget,60), contact: clean(b.contact,30), info: String(b.info || "").trim().slice(0,3000) };
  if (d.name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email) || d.phone.replace(/\D/g,"").length < 7 || !d.country || !d.service)
    return res.status(400).json({ ok: false, error: "Invalid details" });
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return res.status(500).json({ ok: false, error: "Mail not configured" });
  try {
    const port = Number(SMTP_PORT || 465);
    const tx = nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
    const rows = Object.entries(d).map(([k, v]) => "<tr><td><b>" + k + "</b></td><td>" + esc(v) + "</td></tr>").join("");
    await tx.sendMail({ from: process.env.INQUIRY_FROM || SMTP_USER, to: process.env.INQUIRY_TO || SMTP_USER, replyTo: d.email, subject: "Private Inquiry: " + d.service + " (" + d.name + ")", html: "<h3>New private inquiry</h3><table>" + rows + "</table>" });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ ok: false, error: "Send failed" });
  }
};
