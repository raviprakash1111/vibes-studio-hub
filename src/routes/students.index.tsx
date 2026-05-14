import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Search } from "lucide-react";
import { formatINR } from "@/lib/format";

export const Route = createFileRoute("/students/")({
  component: StudentsList,
  head: () => ({ meta: [{ title: "Students — VIBES STUDIO" }] }),
});

function StudentsList() {
  const [q, setQ] = useState("");
  const { data: students = [] } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data } = await supabase.from("students").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const filtered = students.filter((s: any) =>
    [s.name, s.phone, s.batch].filter(Boolean).join(" ").toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-2xl font-bold">Students</h1>
        <Button asChild style={{ background: "var(--gradient-vibes)" }}>
          <Link to="/students/new"><Plus className="w-4 h-4 mr-1" /> Add Student</Link>
        </Button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search by name, phone, batch…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No students yet. Click "Add Student" to get started.</div>
        ) : (
          <div className="divide-y">
            {filtered.map((s: any) => (
              <Link
                key={s.id}
                to="/students/$id"
                params={{ id: s.id }}
                className="flex items-center justify-between gap-3 p-4 hover:bg-muted/50 transition"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{s.name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {s.batch || "—"} · {s.phone || "no phone"} · joined {s.joining_date}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-sm font-semibold hidden sm:block">{formatINR(Number(s.monthly_fee))}/mo</div>
                  <Badge variant={s.admission_paid ? "default" : "destructive"}>
                    {s.admission_paid ? "Admission Paid" : "Admission Due"}
                  </Badge>
                  <Badge variant={s.status === "continuing" ? "secondary" : "outline"}>
                    {s.status === "continuing" ? "Active" : "Stopped"}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}