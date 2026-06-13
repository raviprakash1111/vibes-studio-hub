import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Search,
  MessageCircle,
  ClipboardCopy,
  Sparkles,
  Users,
  UserCheck,
  UserX,
  FileText,
  UserSquare2,
  PhoneCall,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getLocalString, setLocalString } from "@/lib/storage";

export const Route = createFileRoute("/master-msg")({
  component: MasterMsgPage,
  head: () => ({ meta: [{ title: "Master Messaging — VIBES STUDIO" }] }),
});

const DEFAULT_MASTER_TEMPLATE =
  "Hi {name},\n\nGreetings from VIBES STUDIO! 💃🕺\n\n[Write announcement here]\n\n📍 Location: https://maps.app.goo.gl/KsSVzf8koTTx4d6UA\n📞 Contact: 9490267816";

const DRAFT_KEY = "master-msg-draft-v1";

type ContactItem = {
  id: string;
  name: string;
  phone: string;
  category: "student_active" | "student_inactive" | "parent" | "enquiry" | "trainer";
  details: string;
};

function MasterMsgPage() {
  // Filters State
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Selection State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Message Composer State (persisted to localStorage)
  const [message, setMessage] = useState(() => getLocalString(DRAFT_KEY, DEFAULT_MASTER_TEMPLATE));

  // Queries
  const { data: students = [], isLoading: isStudentsLoading } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: families = [], isLoading: isFamiliesLoading } = useQuery({
    queryKey: ["families"],
    queryFn: async () => {
      const { data, error } = await supabase.from("families").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: enquiries = [], isLoading: isEnquiriesLoading } = useQuery({
    queryKey: ["enquiries"],
    queryFn: async () => {
      const { data, error } = await supabase.from("enquiries").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: trainers = [], isLoading: isTrainersLoading } = useQuery({
    queryKey: ["trainers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("trainers").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const isLoading = isStudentsLoading || isFamiliesLoading || isEnquiriesLoading || isTrainersLoading;

  // Persist draft to localStorage
  useEffect(() => {
    setLocalString(DRAFT_KEY, message);
  }, [message]);

  // Map family members or siblings to parent contacts
  const familySiblingsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    students.forEach((s: any) => {
      if (s.family_id) {
        const list = map.get(s.family_id) || [];
        list.push(s.name);
        map.set(s.family_id, list);
      }
    });
    return map;
  }, [students]);

  // Aggregate all contacts
  const allContacts = useMemo(() => {
    const list: ContactItem[] = [];

    // 1. Active & Inactive Students
    students.forEach((s: any) => {
      if (s.phone) {
        list.push({
          id: `student-${s.id}`,
          name: s.name,
          phone: s.phone,
          category: s.status === "continuing" ? "student_active" : "student_inactive",
          details: s.batch ? `Batch: ${s.batch}` : "Student",
        });
      }
    });

    // 2. Parents / Families
    families.forEach((f: any) => {
      if (f.parent_phone) {
        const siblingNames = familySiblingsMap.get(f.id) || [];
        const details = siblingNames.length > 0
          ? `Parent of: ${siblingNames.join(", ")}`
          : "Parent Contact";
        list.push({
          id: `family-${f.id}`,
          name: f.name,
          phone: f.parent_phone,
          category: "parent",
          details,
        });
      }
    });

    // 3. Enquiries / Leads
    enquiries.forEach((e: any) => {
      if (e.phone) {
        list.push({
          id: `enquiry-${e.id}`,
          name: e.name,
          phone: e.phone,
          category: "enquiry",
          details: `Enquiry Status: ${e.status || "new"}`,
        });
      }
    });

    // 4. Trainers
    trainers.forEach((t: any) => {
      if (t.phone) {
        list.push({
          id: `trainer-${t.id}`,
          name: t.name,
          phone: t.phone,
          category: "trainer",
          details: t.specialties ? `Trainer: ${t.specialties}` : "Trainer",
        });
      }
    });

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [students, families, enquiries, trainers, familySiblingsMap]);

  // Apply filters
  const filteredContacts = useMemo(() => {
    return allContacts
      .filter((c) => {
        if (categoryFilter === "all") return true;
        return c.category === categoryFilter;
      })
      .filter((c) => {
        if (!search.trim()) return true;
        const query = search.toLowerCase();
        return (
          c.name.toLowerCase().includes(query) ||
          c.phone.includes(query) ||
          c.details.toLowerCase().includes(query)
        );
      });
  }, [allContacts, categoryFilter, search]);

  // Select all toggler
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allFilteredIds = filteredContacts.map((c) => c.id);
      setSelectedIds(new Set(allFilteredIds));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleToggleContact = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Compile message placeholders
  const compileMessage = (tpl: string, name: string, details: string, category: string) => {
    const readableCategory = {
      student_active: "Active Student",
      student_inactive: "Inactive Student",
      parent: "Parent / Family",
      enquiry: "Enquiry Contact",
      trainer: "Trainer",
    }[category] || "Contact";

    return tpl
      .replace(/{name}/g, name || "there")
      .replace(/{details}/g, details || "")
      .replace(/{category}/g, readableCategory);
  };

  // Get preview contact details
  const previewContact = useMemo(() => {
    if (selectedIds.size === 0) {
      return filteredContacts[0] || null;
    }
    const selectedList = filteredContacts.filter((c) => selectedIds.has(c.id));
    return selectedList[0] || null;
  }, [selectedIds, filteredContacts]);

  // Live message preview rendering
  const messagePreview = useMemo(() => {
    if (!previewContact) return "Select a contact to see message preview.";
    return compileMessage(message, previewContact.name, previewContact.details, previewContact.category);
  }, [message, previewContact]);

  // sequential WhatsApp tab opener
  const handleSendBroadcast = () => {
    const selectedList = allContacts.filter((c) => selectedIds.has(c.id));
    const validRecipients = selectedList.filter((c) => c.phone && c.phone.replace(/\D/g, ""));

    if (validRecipients.length === 0) {
      toast.error("No selected contacts have valid phone numbers");
      return;
    }

    toast.success(`Opening WhatsApp chats for ${validRecipients.length} contact(s)...`);

    validRecipients.forEach((c: any, index: number) => {
      const phone = c.phone.replace(/\D/g, "");
      const msgText = compileMessage(message, c.name, c.details, c.category);
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(msgText)}`;

      // Bypasses browser popup blockers by scheduling sequentially
      setTimeout(() => {
        window.open(url, "_blank");
      }, index * 400);
    });
  };

  // Copy broadcast messages
  const handleCopyMessages = () => {
    const selectedList = allContacts.filter((c) => selectedIds.has(c.id));
    if (selectedList.length === 0) {
      toast.error("No contacts selected");
      return;
    }

    const copiedList = selectedList.map((c: any) => {
      const compiled = compileMessage(message, c.name, c.details, c.category);
      const phoneClean = c.phone ? c.phone.replace(/\D/g, "") : "";
      return `*Recipient: ${c.name} ${phoneClean ? `(${phoneClean})` : ""}*\n${compiled}`;
    });

    const fullText = `*VIBES STUDIO Master Broadcast List*\n\n${copiedList.join("\n\n========================\n\n")}`;

    navigator.clipboard.writeText(fullText).then(() => {
      toast.success("All messages copied to clipboard!");
    }).catch(() => {
      toast.error("Failed to copy list");
    });
  };

  const allSelected = filteredContacts.length > 0 && selectedIds.size === filteredContacts.length;

  // Render category badges with counts
  const categoryBadges = [
    { value: "all", label: "All Contacts", icon: Users, count: allContacts.length },
    { value: "student_active", label: "Active Students", icon: UserCheck, count: allContacts.filter(c => c.category === "student_active").length },
    { value: "student_inactive", label: "Inactive Students", icon: UserX, count: allContacts.filter(c => c.category === "student_inactive").length },
    { value: "parent", label: "Parents", icon: UserSquare2, count: allContacts.filter(c => c.category === "parent").length },
    { value: "enquiry", label: "Enquiries", icon: FileText, count: allContacts.filter(c => c.category === "enquiry").length },
    { value: "trainer", label: "Trainers", icon: PhoneCall, count: allContacts.filter(c => c.category === "trainer").length },
  ];

  return (
    <div className="space-y-6">
      {/* Premium Header Banner */}
      <div
        className="rounded-2xl p-6 text-white shadow-lg relative overflow-hidden"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <MessageCircle className="w-40 h-40" />
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2">
          <Sparkles className="w-7 h-7 animate-pulse" /> Master Messaging Dashboard
        </h1>
        <p className="opacity-95 mt-1 text-sm md:text-base max-w-2xl leading-relaxed">
          The central communication hub for VIBES STUDIO. Reach active dancers, sibling parents, prospective enquiry leads, and trainers in one unified view.
        </p>
      </div>

      {/* Category Quick-Select Tabs */}
      <div className="flex gap-2 flex-wrap pb-1">
        {categoryBadges.map((badge) => {
          const IconComponent = badge.icon;
          const isActive = categoryFilter === badge.value;
          return (
            <button
              key={badge.value}
              onClick={() => {
                setCategoryFilter(badge.value);
                setSelectedIds(new Set()); // Reset selections on tab change
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 cursor-pointer ${
                isActive
                  ? "bg-primary text-white border-primary shadow-sm"
                  : "bg-card text-muted-foreground border-border hover:bg-muted hover:text-foreground"
              }`}
              style={isActive ? { background: "var(--gradient-vibes)" } : undefined}
            >
              <IconComponent className="w-3.5 h-3.5" />
              <span>{badge.label}</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                isActive ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
              }`}>{badge.count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recipient Picker (Left) */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-4 space-y-3 shadow-sm border">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" /> Recipient Selection List
              </h2>
              <Badge variant="secondary" className="text-[10px] font-mono">
                {selectedIds.size} Selected
              </Badge>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9 h-9 text-xs"
                placeholder="Search recipient name, phone, batch, status details..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <XCircle className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Select All Toggle Header */}
            <div className="flex items-center justify-between border-t border-b py-2 px-1 text-xs font-semibold text-muted-foreground bg-muted/20 rounded">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all-master"
                  checked={allSelected}
                  onCheckedChange={handleSelectAll}
                />
                <label htmlFor="select-all-master" className="cursor-pointer uppercase tracking-wider text-[10px] text-muted-foreground select-none">
                  Select All Filtered ({filteredContacts.length})
                </label>
              </div>
              <div>
                <span className="text-[10px]">Filtered Total: {filteredContacts.length}</span>
              </div>
            </div>

            {/* Contacts Scrolling list */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-border border rounded-lg bg-card">
              {isLoading ? (
                <div className="p-8 text-center text-muted-foreground text-xs">Loading unified contact database...</div>
              ) : filteredContacts.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground text-xs">No matching contacts found. Adjust your filters or query.</div>
              ) : (
                filteredContacts.map((c) => {
                  const isChecked = selectedIds.has(c.id);
                  const badgeVariant = {
                    student_active: "secondary" as const,
                    student_inactive: "outline" as const,
                    parent: "default" as const,
                    enquiry: "destructive" as const,
                    trainer: "secondary" as const,
                  }[c.category];

                  const readableLabel = {
                    student_active: "Active" ,
                    student_inactive: "Stopped",
                    parent: "Parent",
                    enquiry: "Lead",
                    trainer: "Trainer",
                  }[c.category];

                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-3 p-3 hover:bg-muted/30 transition-all select-none ${
                        isChecked ? "bg-primary/5 border-l-2 border-primary" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Checkbox
                          id={`chk-${c.id}`}
                          checked={isChecked}
                          onCheckedChange={() => handleToggleContact(c.id)}
                        />
                        <label htmlFor={`chk-${c.id}`} className="min-w-0 flex-1 cursor-pointer">
                          <div className="font-semibold text-sm truncate text-foreground">{c.name}</div>
                          <div className="text-xs text-muted-foreground truncate flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono">{c.phone}</span>
                            <span>·</span>
                            <span className="truncate italic">{c.details}</span>
                          </div>
                        </label>
                      </div>

                      <div className="flex items-center shrink-0">
                        <Badge
                          variant={badgeVariant}
                          className={`text-[9px] py-0.2 px-1.5 font-bold uppercase tracking-wider ${
                            c.category === "parent" ? "bg-purple-100 text-purple-700 hover:bg-purple-100" : ""
                          } ${
                            c.category === "student_active" ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100" : ""
                          }`}
                        >
                          {readableLabel}
                        </Badge>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>

        {/* Messaging Composer (Right) */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-4 space-y-4 shadow-sm border">
            <h2 className="font-bold text-sm text-foreground flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-primary" /> Master Message Composer
            </h2>

            <div className="space-y-1.5 text-xs">
              <Label htmlFor="master-message-area">Message Template</Label>
              <Textarea
                id="master-message-area"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={8}
                className="text-xs leading-relaxed"
                placeholder="Write message template here..."
              />
              <div className="bg-muted/30 p-2 rounded border space-y-1 text-[10px] text-muted-foreground leading-normal mt-2">
                <span className="font-bold text-foreground block mb-0.5">Template Tags Available:</span>
                <div>Use <code className="bg-muted px-1 rounded font-bold text-foreground">{`{name}`}</code> to insert recipient's name.</div>
                <div>Use <code className="bg-muted px-1 rounded font-bold text-foreground">{`{details}`}</code> to insert batch / status details.</div>
                <div>Use <code className="bg-muted px-1 rounded font-bold text-foreground">{`{category}`}</code> to insert contact type (e.g. Active Student).</div>
              </div>
            </div>

            {/* Live Preview Block */}
            <div className="space-y-1.5 pt-2 border-t text-xs">
              <Label className="font-semibold text-muted-foreground uppercase tracking-wider block">
                Live Message Preview {previewContact && `(For: ${previewContact.name})`}
              </Label>
              <div className="p-3 bg-emerald-50/20 border border-emerald-100 rounded-lg text-xs leading-relaxed text-foreground whitespace-pre-wrap font-sans">
                {messagePreview}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col gap-2 pt-2 border-t">
              <Button
                style={{ background: "var(--gradient-vibes)" }}
                disabled={selectedIds.size === 0}
                onClick={handleSendBroadcast}
                className="w-full text-white cursor-pointer hover:shadow-md transition"
              >
                <MessageCircle className="w-4 h-4 mr-2" /> Open WhatsApp Chats ({selectedIds.size})
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={selectedIds.size === 0}
                  onClick={handleCopyMessages}
                  className="text-xs"
                  title="Copy customized text for all selected contacts to clipboard"
                >
                  <ClipboardCopy className="w-3.5 h-3.5 mr-1.5" /> Copy List
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    if (confirm("Reset composer to default announcement template?")) {
                      setMessage(DEFAULT_MASTER_TEMPLATE);
                    }
                  }}
                >
                  Reset Template
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
