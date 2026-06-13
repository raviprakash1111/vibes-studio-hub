import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

const navItems = [
  { to: "/", label: "Dashboard" },
  { to: "/students", label: "Students" },
  { to: "/families", label: "Families" },
  { to: "/bills", label: "Bills" },
  { to: "/dues", label: "Dues" },
  { to: "/reminders", label: "Reminders" },
  { to: "/collections", label: "Collections" },
  { to: "/income", label: "Income" },
<<<<<<< HEAD
  { to: "/enquiries", label: "Enquiries" },
  { to: "/broadcast", label: "Broadcast" },
  { to: "/master-msg", label: "Master Msg" },
  { to: "/analytics", label: "Analytics" },
  { to: "/attendance", label: "Attendance" },
  { to: "/expenses", label: "Expenses" },
  { to: "/trainers", label: "Trainers" },
=======
  { to: "/expenses", label: "Expenses" },
>>>>>>> ba526ab65901d2275dc09e76a24ddbac4359a898
];

export function Layout() {
  const location = useLocation();
  const isPublicReport = location.pathname.startsWith("/report-cards/") || location.pathname.endsWith("/invoice-print");

  if (isPublicReport) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b bg-card sticky top-0 z-10">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                style={{ background: "var(--gradient-vibes)" }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div
                  className="font-bold text-lg leading-tight bg-clip-text text-transparent"
                  style={{ backgroundImage: "var(--gradient-vibes)" }}
                >
                  VIBES STUDIO
                </div>
                <div className="text-xs text-muted-foreground -mt-1">Dance Studio Progress Report</div>
              </div>
            </div>
          </div>
        </header>
        <main className="max-w-3xl mx-auto px-4 py-6">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between flex-wrap gap-3">
          <Link to="/" className="flex items-center gap-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
              style={{ background: "var(--gradient-vibes)" }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div
                className="font-bold text-lg leading-tight bg-clip-text text-transparent"
                style={{ backgroundImage: "var(--gradient-vibes)" }}
              >
                VIBES STUDIO
              </div>
              <div className="text-xs text-muted-foreground -mt-1">Dance Studio Manager</div>
            </div>
          </Link>
          <nav className="flex gap-1">
            {navItems.map((item) => {
              const active =
                item.to === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition ${active
                      ? "text-white"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  style={active ? { background: "var(--gradient-vibes)" } : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}