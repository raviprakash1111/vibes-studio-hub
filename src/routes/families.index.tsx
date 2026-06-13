import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, Search, Plus, Phone, Mail, Percent, ArrowRight } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/families/")({
  component: FamiliesPage,
  head: () => ({ meta: [{ title: "Families — VIBES STUDIO" }] }),
});

function FamiliesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [openAddDialog, setOpenAddDialog] = useState(false);

  // Form states
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [discountType, setDiscountType] = useState("percentage");
  const [discountValue, setDiscountValue] = useState(0);

  // Queries
  const { data: families = [], isLoading: isFamiliesLoading } = useQuery({
    queryKey: ["families"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("families")
        .select("*")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: students = [], isLoading: isStudentsLoading } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  // Mutation to add a new family
  const createFamily = useMutation({
    mutationFn: async (newFamily: any) => {
      const { error } = await supabase.from("families").insert(newFamily);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["families"] });
      toast.success("Family group created successfully");
      setOpenAddDialog(false);
      resetForm();
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to create family group"),
  });

  const resetForm = () => {
    setName("");
    setPhone("");
    setEmail("");
    setDiscountType("percentage");
    setDiscountValue(0);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createFamily.mutate({
      name: name.trim(),
      parent_phone: phone.trim() || null,
      parent_email: email.trim() || null,
      discount_type: discountType,
      discount_value: Number(discountValue) || 0,
    });
  };

  // Maps students to family IDs for fast count lookup
  const familyStudentCountMap = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((s) => {
      if (s.family_id) {
        map.set(s.family_id, (map.get(s.family_id) || 0) + 1);
      }
    });
    return map;
  }, [students]);

  // Filtered families
  const filteredFamilies = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return families;
    return families.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.parent_phone && f.parent_phone.includes(q)) ||
        (f.parent_email && f.parent_email.toLowerCase().includes(q))
    );
  }, [families, search]);

  const kpis = useMemo(() => {
    const totalFamilies = families.length;
    const linkedStudents = students.filter((s) => s.family_id).length;
    const discountFamilies = families.filter((f) => f.discount_value > 0).length;
    return { totalFamilies, linkedStudents, discountFamilies };
  }, [families, students]);

  const isLoading = isFamiliesLoading || isStudentsLoading;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold">Family & Parent Groups</h1>
          <p className="text-sm text-muted-foreground">Link sibling student records and manage unified invoices.</p>
        </div>

        <Dialog open={openAddDialog} onOpenChange={setOpenAddDialog}>
          <DialogTrigger asChild>
            <Button style={{ background: "var(--gradient-vibes)" }}>
              <Plus className="w-4 h-4 mr-1" /> Add Family Group
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleCreateSubmit}>
              <DialogHeader>
                <DialogTitle>Add Family Group</DialogTitle>
              </DialogHeader>
              <div className="grid gap-3 py-3 text-sm">
                <div>
                  <Label htmlFor="fam-name" className="mb-1.5 block">Family Name / Parent Name</Label>
                  <Input
                    id="fam-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Sen Family or Parent Name"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="parent-phone" className="mb-1.5 block">Parent Phone</Label>
                    <Input
                      id="parent-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                    />
                  </div>
                  <div>
                    <Label htmlFor="parent-email" className="mb-1.5 block">Parent Email</Label>
                    <Input
                      id="parent-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. parent@email.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t pt-3 mt-1">
                  <div>
                    <Label htmlFor="disc-type" className="mb-1.5 block">Sibling Discount Type</Label>
                    <Select value={discountType} onValueChange={setDiscountType}>
                      <SelectTrigger id="disc-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percentage">Percentage (%)</SelectItem>
                        <SelectItem value="flat">Flat Value (₹)</SelectItem>
                        <SelectItem value="none">No Discount</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="disc-val" className="mb-1.5 block">Discount Value</Label>
                    <Input
                      id="disc-val"
                      type="number"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value || 0))}
                      disabled={discountType === "none"}
                      min={0}
                    />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpenAddDialog(false)}>Cancel</Button>
                <Button type="submit" disabled={createFamily.isPending} style={{ background: "var(--gradient-vibes)" }}>
                  {createFamily.isPending ? "Creating..." : "Create Group"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Card className="p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-muted-foreground font-semibold uppercase">Total Family Groups</div>
            <div className="text-2xl font-bold mt-1">{kpis.totalFamilies}</div>
          </div>
          <div className="p-3 bg-primary/10 rounded-lg text-primary">
            <Users className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-muted-foreground font-semibold uppercase">Linked Sibling Students</div>
            <div className="text-2xl font-bold mt-1">{kpis.linkedStudents}</div>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg border border-emerald-100">
            <Users className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between shadow-sm">
          <div>
            <div className="text-xs text-muted-foreground font-semibold uppercase">Active Group Discounts</div>
            <div className="text-2xl font-bold mt-1">{kpis.discountFamilies}</div>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-lg border border-purple-100">
            <Percent className="w-5 h-5" />
          </div>
        </Card>
      </div>

      {/* Filters & Search */}
      <div className="flex gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search families by name or parent phone..."
            className="pl-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-muted-foreground text-center">Loading families...</div>
      ) : filteredFamilies.length === 0 ? (
        <div className="p-12 text-center text-muted-foreground border border-dashed rounded-lg bg-card shadow-sm">
          <Users className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <h3 className="font-semibold text-lg text-foreground">No Family Groups Found</h3>
          <p className="text-sm text-muted-foreground/80 mt-1 max-w-md mx-auto">
            {search ? "No parent groups match your search filters." : "Create your first family group to link sibling students, apply discounts, and generate unified parent receipts."}
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 gap-4">
          {filteredFamilies.map((family) => {
            const linkedCount = familyStudentCountMap.get(family.id) || 0;
            return (
              <Card key={family.id} className="p-5 flex flex-col justify-between hover:shadow-md transition bg-card border">
                <div className="space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <h3 className="font-bold text-lg text-foreground truncate">{family.name}</h3>
                    <Badge variant={family.discount_value > 0 ? "default" : "outline"}>
                      {family.discount_value > 0
                        ? `${family.discount_type === "percentage" ? `${family.discount_value}%` : `₹${family.discount_value}`} Discount`
                        : "No Discount"}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                      <span>{family.parent_phone || "no phone"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                      <span className="truncate">{family.parent_email || "no email"}</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Users className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                      <span className="font-medium text-foreground">{linkedCount} sibling{linkedCount !== 1 ? "s" : ""} linked</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t mt-4">
                  <Button asChild variant="outline" className="w-full justify-between hover:bg-muted">
                    <Link to="/families/$id" params={{ id: family.id }}>
                      <span>Manage Group</span>
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </Link>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
