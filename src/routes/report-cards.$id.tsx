import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Award, Music, Brain, Target, Sparkles, Phone, MapPin, Calendar } from "lucide-react";

export const Route = createFileRoute("/report-cards/$id")({
  component: ReportCardViewPage,
  head: () => ({ meta: [{ title: "Dance Progress Report Card — VIBES STUDIO" }] }),
});

function ReportCardViewPage() {
  const { id } = Route.useParams();

  // Query the report card details
  const { data: reportCard, isLoading: isCardLoading, error: cardError } = useQuery({
    queryKey: ["report-card", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_cards")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Query the student's details once the card has loaded
  const studentId = reportCard?.student_id;
  const { data: student, isLoading: isStudentLoading } = useQuery({
    queryKey: ["student", studentId],
    queryFn: async () => {
      if (!studentId) return null;
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .eq("id", studentId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!studentId,
  });

  if (isCardLoading || (studentId && isStudentLoading)) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <div className="w-10 h-10 border-4 border-t-primary border-r-transparent rounded-full animate-spin"></div>
        <p className="text-muted-foreground text-sm font-medium">Preparing Report Card...</p>
      </div>
    );
  }

  if (!reportCard) {
    return (
      <Card className="max-w-md mx-auto p-8 text-center space-y-4 shadow-xl border border-destructive/20 bg-destructive/5 mt-10">
        <h2 className="text-xl font-bold text-destructive">Report Card Not Found</h2>
        <p className="text-muted-foreground text-sm">
          The progress report card link you clicked might be invalid or has been deleted. Please check with VIBES STUDIO.
        </p>
        <Button asChild variant="outline">
          <Link to="/">Go to Dashboard</Link>
        </Button>
      </Card>
    );
  }

  const renderStars = (rating: number) => {
    return (
      <div className="flex gap-1.5" aria-label={`${rating} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <span
            key={star}
            className={`text-2xl transition-all duration-300 ${
              star <= rating ? "text-amber-400 font-bold drop-shadow-sm scale-110" : "text-muted-foreground/20"
            }`}
          >
            ★
          </span>
        ))}
      </div>
    );
  };

  const getMetricProgressStyle = (rating: number) => {
    const percentage = (rating / 5) * 100;
    let color = "bg-primary";
    if (rating <= 2) color = "bg-rose-500";
    else if (rating === 3) color = "bg-amber-500";
    else if (rating === 4) color = "bg-emerald-500";
    else if (rating === 5) color = "bg-sky-500";
    return { width: `${percentage}%`, colorClass: color };
  };

  const metrics = [
    {
      name: "Technique",
      value: reportCard.technique,
      description: "Body alignment, posture, footwork, and execution of dance moves.",
      icon: Award,
      color: "text-amber-500 bg-amber-50",
    },
    {
      name: "Musicality",
      value: reportCard.musicality,
      description: "Rhythm awareness, dancing on beat, and expressing musical highlights.",
      icon: Music,
      color: "text-sky-500 bg-sky-50",
    },
    {
      name: "Choreography Memory",
      value: reportCard.memory,
      description: "Ability to retain routines, transitions, and execute steps without cues.",
      icon: Brain,
      color: "text-purple-500 bg-purple-50",
    },
    {
      name: "Focus & Discipline",
      value: reportCard.focus,
      description: "Class concentration, listening skills, practicing attitude, and energy.",
      icon: Target,
      color: "text-emerald-500 bg-emerald-50",
    },
  ];

  return (
    <div className="max-w-2xl mx-auto space-y-6 px-1">
      {/* Decorative Brand Header inside the page */}
      <Card className="overflow-hidden border border-border shadow-xl relative bg-card">
        <div className="h-3 bg-gradient-to-r from-orange-500 via-pink-500 to-purple-600" />
        <div className="p-6 text-center space-y-4">
          <div className="inline-flex p-3 rounded-full bg-primary/10 text-primary mb-1 animate-pulse">
            <Sparkles className="w-8 h-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-orange-500 via-pink-500 to-purple-600">
            PROGRESS & SKILLS REPORT CARD
          </h1>
          <p className="text-muted-foreground text-sm font-medium tracking-wide uppercase">
            VIBES STUDIO
          </p>

          <div className="border-t border-b py-4 my-2 grid grid-cols-2 gap-4 text-left text-sm">
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground block uppercase font-semibold">Student Name</span>
              <span className="font-bold text-base text-foreground">{student?.name || "Student"}</span>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground block uppercase font-semibold">Dance Batch</span>
              <span className="font-bold text-base text-foreground">{student?.batch || "—"}</span>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground block uppercase font-semibold">Evaluation Date</span>
              <span className="font-bold text-foreground flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                {reportCard.evaluation_date}
              </span>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground block uppercase font-semibold">Status</span>
              <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200">
                Verified Report
              </Badge>
            </div>
          </div>
        </div>
      </Card>

      {/* Skills Assessment Dashboard */}
      <Card className="p-6 shadow-xl border border-border bg-card space-y-6">
        <h2 className="text-xl font-bold border-b pb-2 flex items-center gap-2">
          Skills Breakdown
        </h2>

        <div className="space-y-6">
          {metrics.map((metric) => {
            const IconComponent = metric.icon;
            const progress = getMetricProgressStyle(metric.value);
            return (
              <div key={metric.name} className="space-y-2 border-b border-muted/30 pb-4 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-lg ${metric.color}`}>
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="font-bold text-foreground block">{metric.name}</span>
                      <span className="text-xs text-muted-foreground hidden sm:block">{metric.description}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {renderStars(metric.value)}
                    <span className="text-xs font-semibold text-muted-foreground">{metric.value} / 5</span>
                  </div>
                </div>
                {/* Visual Custom Progress Bar */}
                <div className="h-2.5 w-full bg-secondary rounded-full overflow-hidden mt-1 shadow-inner">
                  <div
                    className={`h-full rounded-full transition-all duration-1000 ${progress.colorClass}`}
                    style={{ width: progress.width }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Instructor Remarks */}
      <Card className="p-6 shadow-xl border border-border bg-card space-y-3 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
        <h2 className="text-xl font-bold border-b pb-2">
          Instructor's Remarks
        </h2>
        <div className="bg-muted/30 p-4 rounded-xl border italic text-muted-foreground whitespace-pre-wrap leading-relaxed text-sm">
          "{reportCard.comments || "The student is performing well and shows great dedication in class. Keep practicing and enjoying the dance journey!"}"
        </div>
      </Card>

      {/* Studio Info / Contact Footer */}
      <Card className="p-6 shadow-xl border border-border bg-card text-center space-y-4 bg-gradient-to-b from-card to-secondary/20">
        <h3 className="font-bold text-md text-foreground">Dancing is creating a sculpture that is visible only for a moment. ✨</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          We are proud of your progress! Consistency is key to mastering any dance form. Keep setting the floor on fire!
        </p>

        <div className="flex flex-col sm:flex-row justify-center items-center gap-4 text-xs text-muted-foreground border-t pt-4">
          <div className="flex items-center gap-1">
            <Phone className="w-3.5 h-3.5 text-primary" />
            <span>Support: +91 9490267816</span>
          </div>
          <div className="flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            <a href="https://maps.app.goo.gl/KsSVzf8koTTx4d6UA" target="_blank" rel="noopener noreferrer" className="hover:underline">
              VIBES STUDIO (View Maps)
            </a>
          </div>
        </div>
      </Card>
    </div>
  );
}
