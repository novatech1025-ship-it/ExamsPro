// supabase/functions/send-email/index.ts
// Deploy: supabase functions deploy send-email
// Set secret: supabase secrets set RESEND_API_KEY=your_key

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM_EMAIL = Deno.env.get("FROM_EMAIL") ?? "noreply@examspro.com";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const { type, to, data } = await req.json();
    const { subject, html } = buildEmail(type, data);

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `ExamsPro <${FROM_EMAIL}>`, to: [to], subject, html }),
    });

    const result = await res.json();
    if (!res.ok) throw new Error(result.message || "Email failed");

    return new Response(JSON.stringify({ success: true, id: result.id }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 400,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});

function buildEmail(type: string, data: any): { subject: string; html: string } {
  const base = (content: string) => `
<!DOCTYPE html><html><head><meta charset="UTF-8"/>
<style>body{font-family:sans-serif;background:#f9fafb;margin:0;padding:0;}
.wrap{max-width:560px;margin:40px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);}
.header{background:linear-gradient(135deg,#059669,#2563eb);padding:32px;text-align:center;color:white;}
.logo{font-size:1.6rem;font-weight:800;letter-spacing:-0.5px;}
.body{padding:32px;}
.btn{display:inline-block;background:#059669;color:white;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:700;margin-top:16px;}
.footer{text-align:center;padding:16px;font-size:0.75rem;color:#9ca3af;border-top:1px solid #f3f4f6;}
</style></head>
<body><div class="wrap">
<div class="header"><div class="logo">Exams<span style="color:#86efac">Pro</span></div></div>
<div class="body">${content}</div>
<div class="footer">© ${new Date().getFullYear()} ExamsPro. This is an automated message.</div>
</div></body></html>`;

  switch (type) {
    case "approved":
      return {
        subject: "✅ Your ExamsPro Account Has Been Approved!",
        html: base(`<h2 style="color:#111827;margin-bottom:8px;">Welcome aboard, ${data.name}! 🎉</h2>
<p style="color:#4b5563;line-height:1.7;">Your teacher account on ExamsPro has been approved by the administrator. You now have full access to create and manage exams.</p>
<p style="color:#4b5563;"><strong>Subject:</strong> ${data.subject || "—"}</p>
<a href="${data.loginUrl || "#"}" class="btn">Go to Teacher Dashboard →</a>`),
      };

    case "graded":
      return {
        subject: `📝 Your exam "${data.examTitle}" has been graded`,
        html: base(`<h2 style="color:#111827;margin-bottom:8px;">Your Results Are Ready</h2>
<p style="color:#4b5563;line-height:1.7;">Hi ${data.studentName}, your exam <strong>${data.examTitle}</strong> has been graded.</p>
<div style="background:${data.passed?"#ecfdf5":"#fef2f2"};border-radius:12px;padding:20px;margin:16px 0;text-align:center;">
  <div style="font-size:2.5rem;font-weight:800;color:${data.passed?"#059669":"#ef4444"}">${data.score}%</div>
  <div style="color:${data.passed?"#065f46":"#991b1b"};font-weight:600;">${data.passed?"✅ PASSED":"❌ FAILED"}</div>
</div>
<a href="${data.reviewUrl || "#"}" class="btn">View Full Results →</a>`),
      };

    case "retake":
      return {
        subject: `🔄 You can retake "${data.examTitle}"`,
        html: base(`<h2 style="color:#111827;margin-bottom:8px;">Retake Allowed</h2>
<p style="color:#4b5563;line-height:1.7;">Hi ${data.studentName}, your teacher has allowed you to retake the exam <strong>${data.examTitle}</strong>. Your previous submission has been cleared.</p>
<a href="${data.examUrl || "#"}" class="btn">Start Retake →</a>`),
      };

    case "broadcast":
      return {
        subject: `📢 Message from ExamsPro Admin`,
        html: base(`<h2 style="color:#111827;margin-bottom:8px;">Platform Announcement</h2>
<p style="color:#4b5563;line-height:1.7;">${data.message}</p>`),
      };

    case "welcome_student":
      return {
        subject: "🎓 Welcome to ExamsPro!",
        html: base(`<h2 style="color:#111827;margin-bottom:8px;">Welcome, ${data.name}!</h2>
<p style="color:#4b5563;line-height:1.7;">Your student account has been created successfully. You can now access available exams using your access code.</p>
<p style="color:#4b5563;"><strong>Class:</strong> ${data.class || "—"}</p>
<a href="${data.loginUrl || "#"}" class="btn">Go to Student Portal →</a>`),
      };

    default:
      return { subject: "ExamsPro Notification", html: base(`<p>${data.message || "You have a new notification."}</p>`) };
  }
}
