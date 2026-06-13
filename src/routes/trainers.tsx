import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plus,
  Pencil,
  Trash2,
  Users,
  CreditCard,
  DollarSign,
  CalendarCheck,
  ClipboardCopy,
  Mail,
  Phone,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { formatINR, monthLabel, currentMonth } from "@/lib/format";
import { useTrainers } from "@/hooks/useTrainers";
import { QK } from "@/lib/queryKeys";

export const Route = createFileRoute("/trainers")({
  component: TrainersPage,
  head: () => ({ meta: [{ title: "Trainer Management & Payroll — VIBES STUDIO" }] }),
});

function TrainersPage() {
  const qc = useQueryClient();
  const [trainerDialogOpen, setTrainerDialogOpen] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<any>(null);

  // Month Selector for Payroll
  const [payrollMonth, setPayrollMonth] = useState(() => currentMonth());

  // Form states
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    specialties: "",
    status: "active",
    comp_type: "fixed",
    rate: "",
  });

  // Queries
  const { data: trainers = [], isLoading: loadingTrainers } = useTrainers();

  const { data: schedules = [], isLoading: loadingSchedules } = useQuery({
    queryKey: ["schedules-all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("schedules").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: attendance = [], isLoading: loadingAttendance } = useQuery({
    queryKey: ["attendance-all-months"],
    queryFn: async () => {
      const { data, error } = await supabase.from("attendance").select("batch, class_date, status");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Payroll computations
  const payrollData = useMemo(() => {
    return trainers.map((trainer: any) => {
      // Find batches taught by this trainer
      const trainerBatches = Array.from(
        new Set(
          schedules
            .filter((s: any) => s.trainer_id === trainer.id)
            .map((s: any) => s.batch)
        )
      );

      // Unique dates where attendance was marked for this trainer's batches in the target month
      const sessionKeys = new Set<string>();
      attendance.forEach((att: any) => {
        if (
          att.class_date.startsWith(payrollMonth) &&
          trainerBatches.includes(att.batch)
        ) {
          sessionKeys.add(`${att.batch}_${att.class_date}`);
        }
      });

      const sessionsCount = sessionKeys.size;
      const calculatedSalary =
        trainer.comp_type === "fixed"
          ? Number(trainer.rate)
          : sessionsCount * Number(trainer.rate);

      return {
        ...trainer,
        sessionsCount,
        calculatedSalary,
        trainerBatches,
      };
    });
  }, [trainers, schedules, attendance, payrollMonth]);

  // Overall KPIs
  const kpis = useMemo(() => {
    const activeCount = trainers.filter((t: any) => t.status === "active").length;
    const monthlyPayrollTotal = payrollData
      .filter((p: any) => p.status === "active")
      .reduce((sum, p) => sum + p.calculatedSalary, 0);

    return { activeCount, monthlyPayrollTotal };
  }, [trainers, payrollData]);

  // Mutations
  const addTrainer = useMutation({
    mutationFn: async (payload: any) => {
      const { error } = await supabase.from("trainers").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.trainers });
      qc.invalidateQueries({ queryKey: QK.trainersActive });
      setTrainerDialogOpen(false);
      resetForm();
      toast.success("Trainer profile created successfully");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to create trainer");
    },
  });

  const updateTrainer = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      const { error } = await supabase.from("trainers").update(payload).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.trainers });
      qc.invalidateQueries({ queryKey: QK.trainersActive });
      qc.invalidateQueries({ queryKey: QK.schedulesAll });
      setTrainerDialogOpen(false);
      setEditingTrainer(null);
      resetForm();
      toast.success("Trainer profile updated");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to update trainer");
    },
  });

  const deleteTrainer = useMutation({
    mutationFn: async (id: string) => {
      // Set trainer_id to null in schedules first (SQL cascade is handled, but we explicitly delete)
      await supabase.from("schedules").update({ trainer_id: null }).eq("trainer_id", id);
      const { error } = await supabase.from("trainers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK.trainers });
      qc.invalidateQueries({ queryKey: QK.trainersActive });
      qc.invalidateQueries({ queryKey: QK.schedules });
      toast.success("Trainer deleted");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to delete trainer");
    },
  });

  const resetForm = () => {
    setFormData({
      name: "",
      phone: "",
      email: "",
      specialties: "",
      status: "active",
      comp_type: "fixed",
      rate: "",
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast.error("Please enter instructor's name");
      return;
    }

    const payload = {
      name: formData.name,
      phone: formData.phone || null,
      email: formData.email || null,
      specialties: formData.specialties || null,
      status: formData.status,
      comp_type: formData.comp_type,
      rate: Number(formData.rate || 0),
    };

    if (editingTrainer) {
      updateTrainer.mutate({ id: editingTrainer.id, payload });
    } else {
      addTrainer.mutate(payload);
    }
  };

  const handleEditClick = (trainer: any) => {
    setEditingTrainer(trainer);
    setFormData({
      name: trainer.name,
      phone: trainer.phone || "",
      email: trainer.email || "",
      specialties: trainer.specialties || "",
      status: trainer.status,
      comp_type: trainer.comp_type,
      rate: String(trainer.rate),
    });
    setTrainerDialogOpen(true);
  };

  const copySalarySlip = (trainerInfo: any) => {
    const monthFormatted = monthLabel(payrollMonth);
    const slipText =
      `💃 *VIBES STUDIO - SALARY SLIP* 🕺\n` +
      `-----------------------------------\n` +
      `📅 *Month:* ${monthFormatted}\n\n` +
      `👤 *Instructor:* ${trainerInfo.name}\n` +
      `📞 *Phone:* ${trainerInfo.phone || "—"}\n` +
      `✨ *Specialties:* ${trainerInfo.specialties || "—"}\n` +
      `-----------------------------------\n` +
      `💳 *Wage Type:* ${trainerInfo.comp_type === "fixed" ? "Fixed Monthly Salary" : "Per-Class Rate"}\n` +
      `💰 *Rate Structure:* ${formatINR(trainerInfo.rate)}${trainerInfo.comp_type === "fixed" ? "/month" : "/class"}\n` +
      `📊 *Sessions Held:* ${trainerInfo.sessionsCount} classes\n` +
      `-----------------------------------\n` +
      `💵 *NET PAYABLE:* *${formatINR(trainerInfo.calculatedSalary)}*\n\n` +
      `📍 *Location:* https://maps.app.goo.gl/KsSVzf8koTTx4d6UA\n` +
      `📞 *Contact Studio:* 9490267816\n\n` +
      `Thank you for your passion and dedication to our dancers! 🙏✨`;

    navigator.clipboard.writeText(slipText);
    toast.success(`Salary slip for ${trainerInfo.name} copied to clipboard!`);
  };

  const isLoading = loadingTrainers || loadingSchedules || loadingAttendance;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div
        className="rounded-2xl p-6 text-white"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <Users className="w-6 h-6 animate-pulse" /> Instructor & Trainer Management
        </h1>
        <p className="opacity-90 mt-1">
          Manage dance trainers, configure monthly or session-wise compensation rates, and generate payroll slips.
        </p>
      </div>

      <Tabs defaultValue="directory" className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-6">
          <TabsTrigger value="directory" className="flex items-center gap-1.5">
            <Users className="w-4 h-4" /> Trainers Directory
          </TabsTrigger>
          <TabsTrigger value="payroll" className="flex items-center gap-1.5">
            <CreditCard className="w-4 h-4" /> Monthly Payroll
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Trainers Directory */}
        <TabsContent value="directory" className="space-y-6">
          <div className="flex justify-between items-center flex-wrap gap-3">
            {/* KPIs */}
            <div className="flex gap-4">
              <Card className="px-4 py-2 flex items-center gap-2.5">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span className="text-xs text-muted-foreground font-semibold">
                  {kpis.activeCount} Active Instructors
                </span>
              </Card>
              <Card className="px-4 py-2 flex items-center gap-2.5">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                <span className="text-xs text-muted-foreground font-semibold">
                  Estimated Payroll: {formatINR(kpis.monthlyPayrollTotal)}
                </span>
              </Card>
            </div>

            <Button
              style={{ background: "var(--gradient-vibes)" }}
              onClick={() => {
                setEditingTrainer(null);
                resetForm();
                setTrainerDialogOpen(true);
              }}
              className="cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1.5" /> Add Trainer
            </Button>
          </div>

          {isLoading ? (
            <div className="p-12 text-center text-muted-foreground">Loading trainers...</div>
          ) : trainers.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground border rounded-xl bg-card">
              No trainers registered yet. Click "Add Trainer" to create profiles.
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {trainers.map((trainer: any) => (
                <Card key={trainer.id} className="p-5 flex flex-col justify-between hover:shadow-md transition-shadow relative overflow-hidden">
                  <div className="absolute right-3 top-3">
                    <Badge variant={trainer.status === "active" ? "default" : "secondary"}>
                      {trainer.status === "active" ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <h3 className="font-bold text-lg text-foreground">{trainer.name}</h3>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {trainer.specialties || "No specialties logged"}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-muted-foreground pt-1.5 border-t">
                      {trainer.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5" /> {trainer.phone}
                        </div>
                      )}
                      {trainer.email && (
                        <div className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5" /> {trainer.email}
                        </div>
                      )}
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <CreditCard className="w-3.5 h-3.5 text-primary" />
                        {trainer.comp_type === "fixed" ? "Fixed salary" : "Per-class wage"}: {formatINR(trainer.rate)}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-1.5 pt-4 mt-4 border-t">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleEditClick(trainer)}
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (confirm("Delete this instructor profile? Schedules assigned to them will be set to no trainer.")) {
                          deleteTrainer.mutate(trainer.id);
                        }
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Monthly Payroll */}
        <TabsContent value="payroll" className="space-y-4">
          <Card className="p-4 flex flex-col md:flex-row gap-4 items-end justify-between">
            <div className="space-y-1 w-full md:max-w-xs">
              <Label htmlFor="payroll-month">Select Salary Month</Label>
              <Input
                id="payroll-month"
                type="month"
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(e.target.value)}
                className="h-10"
              />
            </div>
            <div className="text-right text-xs text-muted-foreground">
              Calculates sessions using marked attendance logs for active batches.
            </div>
          </Card>

          <Card className="overflow-hidden shadow-sm border">
            {isLoading ? (
              <div className="p-12 text-center text-muted-foreground">Computing payroll...</div>
            ) : payrollData.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">
                No active trainers logged to compute salaries.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Instructor</th>
                      <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Specialties</th>
                      <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Wages Plan</th>
                      <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground text-center">Sessions Held</th>
                      <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground text-right">Net Payable</th>
                      <th className="p-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground text-center">Salary Slip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {payrollData.map((item: any) => (
                      <tr key={item.id} className="hover:bg-muted/10 transition-colors">
                        <td className="p-4 align-middle font-bold text-foreground">{item.name}</td>
                        <td className="p-4 align-middle text-muted-foreground text-xs">{item.specialties || "—"}</td>
                        <td className="p-4 align-middle">
                          <Badge variant="outline">
                            {item.comp_type === "fixed" ? "Fixed Monthly" : "Per-Class"}
                          </Badge>
                          <span className="text-xs text-muted-foreground block mt-0.5">
                            {formatINR(item.rate)}
                          </span>
                        </td>
                        <td className="p-4 align-middle text-center font-medium">
                          {item.sessionsCount} classes
                        </td>
                        <td className="p-4 align-middle text-right font-extrabold text-emerald-600 whitespace-nowrap">
                          {formatINR(item.calculatedSalary)}
                        </td>
                        <td className="p-4 align-middle text-center">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs gap-1 border-primary/30 text-primary hover:bg-primary/5 cursor-pointer"
                            onClick={() => copySalarySlip(item)}
                          >
                            <ClipboardCopy className="w-3.5 h-3.5" /> Copy Slip
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Record / Edit Trainer Dialog */}
      <Dialog open={trainerDialogOpen} onOpenChange={setTrainerDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingTrainer ? "Edit Instructor" : "Add Instructor"}</DialogTitle>
            <DialogDescription>
              Set up teacher details and compensation rate guidelines.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4 pt-2">
            <div className="space-y-1">
              <Label htmlFor="tr-name">Instructor Name</Label>
              <Input
                id="tr-name"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. John Doe"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="tr-phone">Phone</Label>
              <Input
                id="tr-phone"
                value={formData.phone}
                onChange={(e) => setFormData((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="e.g. 9876543210"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="tr-email">Email</Label>
              <Input
                id="tr-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="e.g. johndoe@gmail.com"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="tr-spec">Dance Specialties</Label>
              <Input
                id="tr-spec"
                value={formData.specialties}
                onChange={(e) => setFormData((prev) => ({ ...prev, specialties: e.target.value }))}
                placeholder="e.g. Hip Hop, Contemporary, Salsa"
              />
            </div>

            <div className="space-y-1">
              <Label>Status</Label>
              <Select
                value={formData.status}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, status: v }))}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Wage Agreement Plan</Label>
              <Select
                value={formData.comp_type}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, comp_type: v }))}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">Fixed Monthly Salary</SelectItem>
                  <SelectItem value="per_class">Per-Class Wage Rate</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="tr-rate">
                {formData.comp_type === "fixed" ? "Monthly Salary Amount (₹)" : "Wage per Class (₹)"}
              </Label>
              <Input
                id="tr-rate"
                type="number"
                value={formData.rate}
                onChange={(e) => setFormData((prev) => ({ ...prev, rate: e.target.value }))}
                placeholder="e.g. 15000 or 800"
                required
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setTrainerDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" style={{ background: "var(--gradient-vibes)" }} disabled={addTrainer.isPending || updateTrainer.isPending}>
                {addTrainer.isPending || updateTrainer.isPending ? "Saving..." : "Save Trainer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
