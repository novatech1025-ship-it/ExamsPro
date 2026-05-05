# 🛡️ ExamsPro — Secure AI-Powered Examination Platform

A full-featured, multi-role online examination system with AI question generation, real-time proctoring, auto-grading, and analytics — powered by Supabase.

---

## 🚀 Quick Start

### 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a free account
2. Click **New Project**, fill in a name and password
3. Wait for the project to be ready (~2 minutes)

### 2. Run the Database Schema
1. In your Supabase dashboard, click **SQL Editor** in the left sidebar
2. Click **New Query**
3. Copy the entire contents of `supabase_schema.sql`
4. Paste it into the editor and click **Run**
5. You should see "Success" for all statements

### 3. Configure the App
Open `js/app.js` and replace the placeholder credentials at the top:

```javascript
const SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY';
```

To find these values:
- Go to your Supabase project → **Settings** → **API**
- Copy the **Project URL** and the **anon / public** key

### 4. Open the App
Open `index.html` in your browser (or serve it with a local server):

```bash
# Using Python
python -m http.server 8000

# Using Node.js
npx serve .

# Or just open index.html directly in Chrome/Firefox
```

---

## 🔑 Default Admin Password
The default admin password is: **`admin123`**

To access Admin: Triple-click the copyright text in the footer of the homepage.

**Change this immediately** in Admin → Site Settings → Security.

---

## 👤 User Roles & Flow

### Administrator
- Access: Triple-click footer on homepage → enter password
- Controls: Users, access codes, exams, notifications, site settings
- No Supabase account needed — password stored in `site_settings` table

### Teachers
1. Admin generates a **Teacher access code** (Admin → Access Codes → Generate)
2. Teacher visits `/pages/AccessPortal.html`, selects Teacher, enters code
3. Teacher completes profile setup
4. Teacher waits for **Admin approval**
5. Once approved → Full teacher dashboard access

### Students
1. Admin or Teacher shares a **Student access code**
2. Student visits `/pages/AccessPortal.html`, selects Student, enters code
3. Student completes profile → **Immediate access** (no approval needed)

---

## 📁 Project Structure

```
examspro/
├── index.html                    # Landing page (public)
├── supabase_schema.sql           # Database schema — run this first
├── README.md                     # This file
│
├── css/
│   └── main.css                  # Full design system & component styles
│
├── js/
│   └── app.js                    # Supabase client, DB helpers, AI, utilities
│
└── pages/
    ├── AccessPortal.html         # Access code entry for teachers & students
    ├── SetupProfile.html         # New user profile setup
    ├── PendingApproval.html      # Teacher waiting for admin approval
    ├── ProfileSettings.html      # Shared profile editor (teacher & student)
    │
    ├── admin/
    │   ├── AdminDashboard.html   # Admin overview & stats
    │   ├── AdminUsers.html       # Manage all teachers & students
    │   ├── AdminCodes.html       # Generate & manage access codes
    │   ├── AdminExams.html       # View all platform exams
    │   ├── AdminNotifications.html # Broadcast messages
    │   └── AdminSettings.html    # Site settings & admin password
    │
    ├── teacher/
    │   ├── TeacherDashboard.html # Teacher overview & live stats
    │   ├── TeacherExams.html     # Exam list with actions
    │   ├── CreateExam.html       # 3-tab exam creator
    │   ├── EditExam.html         # Edit existing exam
    │   ├── PreviewExam.html      # Read-only student preview
    │   ├── AIExamGenerator.html  # AI-powered exam generation wizard
    │   ├── ExamRoster.html       # Live student roster per exam
    │   ├── TeacherResults.html   # All submissions with grading actions
    │   ├── GradeSubmission.html  # Per-submission grading panel
    │   ├── TeacherAnalytics.html # Charts: scores, pass rates, distributions
    │   └── TeacherStudents.html  # Student performance overview
    │
    └── student/
        ├── StudentDashboard.html # Student overview & quick links
        ├── StudentExams.html     # Available & completed exams
        ├── TakeExam.html         # Secure locked-down exam environment
        ├── StudentResults.html   # All results with review links
        ├── StudentAnalytics.html # Performance charts & trends
        └── ExamReview.html       # Shared answer review (teacher & student)
```

---

## 🤖 AI Features

ExamsPro uses the **Anthropic Claude API** for:

| Feature | Description |
|---|---|
| AI Question Generation | Generate full exams from subject + objectives |
| PDF/Image Extraction | Extract questions from uploaded documents |
| AI Essay Grading | Auto-grade essay answers with feedback |
| Auto-Mark All | Grade all essays in a submission at once |
| Raw Text Parsing | Paste question text → AI structures it |

**Note:** AI features require the Anthropic API to be configured. The app uses `claude-sonnet-4-20250514`. The API key is handled by the platform — no configuration needed when using Claude.ai artifacts.

---

## 🔒 Exam Security Features

| Feature | How It Works |
|---|---|
| Fullscreen Lock | Exam enters fullscreen; exiting triggers violation |
| Tab Switch Detection | `visibilitychange` event logs violation |
| Focus Loss Detection | `window.blur` triggers violation |
| Copy/Paste Blocking | `copy`, `paste` events are cancelled |
| Right-Click Disabled | `contextmenu` event is cancelled |
| Keyboard Shortcuts | Ctrl+C/V/A/P/F/S/U and Escape blocked |
| AI Webcam Proctoring | Detects face absence, multiple faces, phones |
| Auto-Submit | Submits exam on max violation threshold |
| Question Auto-save | Answers saved to DB every 30 seconds |

---

## 🗄️ Database Schema Overview

| Table | Purpose |
|---|---|
| `users` | Teachers and students (role-based) |
| `access_codes` | One-time codes for registration |
| `exams` | Exam records with settings JSON |
| `questions` | Per-exam questions (MCQ/short/essay) |
| `submissions` | Student answers, scores, violations |
| `violations` | Per-violation log for each submission |
| `notifications` | In-app notifications for all users |
| `site_settings` | Platform-wide configuration (1 row) |

---

## 🎨 Color System

| Color | Hex | Usage |
|---|---|---|
| Green-600 | `#059669` | Primary actions, success states |
| Blue-600 | `#2563eb` | Secondary actions, info states |
| Gold | `#f59e0b` | Warnings, essay questions, pending |
| Red | `#ef4444` | Violations, failures, danger |
| Gray-900 | `#111827` | Sidebar, dark UI elements |

---

## 📊 Supabase Tables Quick Reference

### Generate Access Codes (Admin)
```sql
INSERT INTO access_codes (code, type)
VALUES ('TCH-ABCD1234', 'teacher'), ('STU-XYZ98765', 'student');
```

### Check Pending Teachers
```sql
SELECT * FROM users WHERE role = 'teacher' AND approved = false;
```

### View All Submissions with Scores
```sql
SELECT u.name, e.title, s.score_percentage, s.status
FROM submissions s
JOIN users u ON u.id = s.student_id
JOIN exams e ON e.id = s.exam_id
ORDER BY s.submitted_at DESC;
```

---

## 🚢 Deployment

### Option A: Static Hosting (Recommended)
Upload all files to any static host:
- **Netlify**: Drag & drop the `examspro` folder at netlify.com/drop
- **Vercel**: `npx vercel` in the project directory
- **GitHub Pages**: Push to a repo, enable Pages on `main` branch

### Option B: Local Server
```bash
cd examspro
python -m http.server 8080
# Open http://localhost:8080
```

---

## ⚠️ Important Notes

1. **Supabase URL & Key**: Must be updated in `js/app.js` before the app works
2. **Admin Password**: Default is `admin123` — change immediately in Settings
3. **RLS Policies**: The schema uses permissive RLS for simplicity. For production, implement user-session-based RLS
4. **Profile Pictures**: Stored as base64 in the database. For production, use Supabase Storage
5. **AI Grading**: Essay AI grading uses the Anthropic API — ensure it's available in your environment

---

## 📞 Support

- Default admin email: `admin@examspro.com`
- Change all contact info in Admin → Site Settings → Contact

---

*Built with ExamsPro v1.0 · Powered by Supabase & Claude AI*
