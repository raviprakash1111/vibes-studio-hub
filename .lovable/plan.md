## VIBES STUDIO — Studio Management App

A clean, simple web app to manage students, admissions, bills, and income for your dance studio. No login (open access). Sunset Blaze color theme (orange → pink → purple).

### Pages (separate routes)

1. **Home / Dashboard** (`/`)
   - Big "VIBES STUDIO" header
   - 4 summary cards: Total Students, Active Students, This Month's Income, This Year's Income
   - Quick action buttons: Add Student, New Bill
   - Recent bills list (last 5)

2. **Students** (`/students`)
   - Table/list of all students with search
   - Columns: Name, Phone, Batch, Joining Date, Admission Fee (Paid/Unpaid), Status (Continuing/Stopped)
   - "Add Student" button → opens form
   - Click a row → student detail page

3. **Add / Edit Student** (`/students/new`, `/students/$id`)
   - Fields: Name, Phone, Age, Dance style/Batch, Joining date, Monthly fee, Admission fee amount, Admission fee paid (yes/no), Status (continuing / stopped class), Notes
   - View student's full bill history on detail page

4. **Bill Book** (`/bills`)
   - List of all bills with filters (month, student, payment mode)
   - Each bill: Student name, Month covered, Amount, Date, Payment mode (Cash / UPI / Card / Bank Transfer)
   - "New Bill" button → form (pick student from dropdown, auto-fills monthly fee)
   - Printable receipt view

5. **Income** (`/income`)
   - Monthly income chart (bar chart, last 12 months)
   - Yearly income totals
   - Breakdown by payment mode
   - Filter by year

### Data Storage

Uses **Lovable Cloud** (database) so data persists across devices and sessions. Tables:
- `students` — name, phone, age, batch, joining_date, monthly_fee, admission_fee, admission_paid, status, notes
- `bills` — student_id, month, amount, payment_date, payment_mode

Since you chose "no login", the tables will be readable/writable without authentication. Anyone with the app URL can view and edit — keep the URL private.

### Design

- **Theme**: Sunset Blaze — orange (#ff6b35), amber (#f7931e), pink (#e84393), purple (#6c5ce7)
- Gradient accents on header and primary buttons
- Clean white cards on light background, generous spacing
- Large readable text, mobile-friendly layout
- Simple navigation bar at top with: Dashboard · Students · Bills · Income

### Tech

TanStack Start + Tailwind + shadcn/ui components (cards, table, dialog, form, date picker, recharts for income chart). Lovable Cloud for the database.

### Out of scope (can add later)

- Login/auth, SMS reminders for unpaid fees, attendance tracking, multi-staff roles, exporting to Excel.
