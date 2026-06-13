/**
 * Centralized TanStack Query key registry.
 * Always import from here — never use raw string arrays.
 * This prevents silent cache bugs from key typos.
 */
export const QK = {
  // Core entities
  students:         ["students"]              as const,
  bills:            ["bills"]                as const,
  trainers:         ["trainers"]             as const,
  trainersActive:   ["trainers-active"]      as const,
  schedules:        ["attendance-schedules"] as const,
  schedulesAll:     ["schedules-all"]        as const,
  families:         ["families"]             as const,
  enquiries:        ["enquiries"]            as const,
  expenses:         ["expenses"]             as const,

  // Attendance
  attendanceStudents: ["attendance-students"]  as const,
  attendanceRecords:  (date: string) => ["attendance-records", date] as const,
  attendanceAll:      ["attendance-all-months"] as const,

  // Analytics (separate keys so they don't share cache with mutations)
  analyticsStudents:  ["analytics-students"]  as const,
  analyticsBills:     ["analytics-bills"]     as const,
  analyticsEnquiries: ["analytics-enquiries"] as const,
  analyticsExpenses:  ["analytics-expenses"]  as const,

  // Per-student
  student:           (id: string) => ["student", id]                as const,
  studentBills:      (id: string) => ["student-bills", id]          as const,
  studentAttendance: (id: string) => ["student-attendance", id]     as const,
  studentReportCards:(id: string) => ["student-report-cards", id]   as const,

  // Family
  family:            (id: string) => ["family", id]                 as const,

  // Misc
  dashboardStats:   ["dashboard-stats"]      as const,
  duesPresets:      ["dues-presets"]         as const,
  broadcastStudents:["students-broadcast"]   as const,
} as const;
