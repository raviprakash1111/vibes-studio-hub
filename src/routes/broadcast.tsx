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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  MessageCircle,
  ClipboardCopy,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useStudents } from "@/hooks/useStudents";
import { getLocalString, setLocalString } from "@/lib/storage";

export const Route = createFileRoute("/broadcast")({
  component: BroadcastPage,
  head: () => ({ meta: [{ title: "Broadcast Announcements — VIBES STUDIO" }] }),
});

const DEFAULT_BROADCAST_TEMPLATE =
  "Hi {name},\n\nThis is a quick announcement from VIBES STUDIO:\n\n[Write announcement here]\n\n📍 Location: https://maps.app.goo.gl/KsSVzf8koTTx4d6UA\n📞 Contact: 9490267816";

const DRAFT_KEY = "broadcast-draft-v1";

function BroadcastPage() {
  // Filters State
  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("continuing");

  // Selection State
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Message Composer State (persisted to localStorage)
  const [message, setMessage] = useState(() => getLocalString(DRAFT_KEY, DEFAULT_BROADCAST_TEMPLATE));

  // Fetch Students via shared hook
  const { data: students = [], isLoading } = useStudents();

  // Persist draft to localStorage via helper
  useEffect(() => {
    setLocalString(DRAFT_KEY, message);
  }, [message]);

  // Extract dynamic batch options
  const batchOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s: any) => s.batch && set.add(s.batch));
    return Array.from(set).sort();
  }, [students]);

  // Apply filters
  const filteredStudents = useMemo(() => {
    return students
      .filter((s: any) => {
        if (!search.trim()) return true;
        const haystack = [s.name, s.phone, s.batch].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(search.toLowerCase());
      })
      .filter((s: any) => {
        if (batchFilter === "all") return true;
        return s.batch === batchFilter;
      })
      .filter((s: any) => {
        if (statusFilter === "all") return true;
        return s.status === statusFilter;
      });
  }, [students, search, batchFilter, statusFilter]);

  // Update selection when filtering changes
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allFilteredIds = filteredStudents.map((s: any) => s.id);
      setSelectedIds(new Set(allFilteredIds));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleToggleStudent = (id: string) => {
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

  // Compile message variables
  const compileMessage = (tpl: string, studentName: string, studentBatch: string) => {
    return tpl
      .replace(/{name}/g, studentName || "Student")
      .replace(/{batch}/g, studentBatch || "class");
  };

  // Get preview student details
  const previewStudent = useMemo(() => {
    if (selectedIds.size === 0) {
      return filteredStudents[0] || null;
    }
    const selectedList = filteredStudents.filter((s: any) => selectedIds.has(s.id));
    return selectedList[0] || null;
  }, [selectedIds, filteredStudents]);

  // Live message preview rendering
  const messagePreview = useMemo(() => {
    if (!previewStudent) return "Select a student to see message preview.";
    return compileMessage(message, previewStudent.name, previewStudent.batch || "");
  }, [message, previewStudent]);

  // sequential WhatsApp tab opener
  const handleSendBroadcast = () => {
    const selectedStudents = students.filter((s: any) => selectedIds.has(s.id));
    const validRecipients = selectedStudents.filter((s: any) => s.phone && s.phone.replace(/\D/g, ""));

    if (validRecipients.length === 0) {
      toast.error("No selected students have valid phone numbers");
      return;
    }

    toast.success(`Opening WhatsApp chats for ${validRecipients.length} student(s)...`);

    validRecipients.forEach((s: any, index: number) => {
      const phone = s.phone.replace(/\D/g, "");
      const msgText = compileMessage(message, s.name, s.batch || "");
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(msgText)}`;

      // Bypasses browser popup blockers by scheduling sequentially
      setTimeout(() => {
        window.open(url, "_blank");
      }, index * 400);
    });
  };

  // Copy broadcast messages
  const handleCopyMessages = () => {
    const selectedStudents = students.filter((s: any) => selectedIds.has(s.id));
    if (selectedStudents.length === 0) {
      toast.error("No students selected");
      return;
    }

    const copiedList = selectedStudents.map((s: any) => {
      const compiled = compileMessage(message, s.name, s.batch || "");
      const phoneClean = s.phone ? s.phone.replace(/\D/g, "") : "";
      return `*Recipient: ${s.name} ${phoneClean ? `(${phoneClean})` : ""}*\n${compiled}`;
    });

    const fullText = `*VIBES STUDIO Broadcast List*\n\n${copiedList.join("\n\n========================\n\n")}`;

    navigator.clipboard.writeText(fullText).then(() => {
      toast.success("All broadcast messages copied to clipboard!");
    }).catch(() => {
      toast.error("Failed to copy list");
    });
  };

  const allSelected = filteredStudents.length > 0 && selectedIds.size === filteredStudents.length;

  return (
    <div className="space-y-6">
      {/* Banner / Header */}
      <div
        className="rounded-2xl p-6 text-white"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <Sparkles className="w-6 h-6 animate-pulse" /> WhatsApp Broadcast & Announcements
        </h1>
        <p className="opacity-90 mt-1">
          Send bulk custom WhatsApp announcements to dance styles, batches, or all registered students.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recipient Filters and Select List (Left Col) */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-4 space-y-3">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" /> Recipient Selector
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9 h-9"
                  placeholder="Search by name, phone, batch…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <Select value={batchFilter} onValueChange={setBatchFilter}>
                <SelectTrigger className="w-full sm:w-[160px] h-9">
                  <SelectValue placeholder="Batch Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Batches</SelectItem>
                  {batchOptions.map((b) => (
                    <SelectItem key={b} value={b}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-[150px] h-9">
                  <SelectValue placeholder="Status Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="continuing">Continuing (Active)</SelectItem>
                  <SelectItem value="stopped">Stopped</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Recipient Selection Header */}
            <div className="flex items-center justify-between border-t border-b py-2 px-1 text-xs font-semibold text-muted-foreground">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all-broadcast"
                  checked={allSelected}
                  onCheckedChange={handleSelectAll}
                />
                <label htmlFor="select-all-broadcast" className="cursor-pointer uppercase tracking-wider">
                  Select All Filtered ({filteredStudents.length})
                </label>
              </div>
              <div>
                <span>Selected: {selectedIds.size} / {students.length}</span>
              </div>
            </div>

            {/* Recipients Scroll Area */}
            <div className="max-h-[360px] overflow-y-auto divide-y divide-border">
              {isLoading ? (
                <div className="p-8 text-center text-muted-foreground text-sm">Loading student list...</div>
              ) : filteredStudents.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">No students match the criteria.</div>
              ) : (
                filteredStudents.map((s: any) => {
                  const isChecked = selectedIds.has(s.id);
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-3 p-3 hover:bg-muted/30 transition-all ${
                        isChecked ? "bg-primary/5" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Checkbox
                          id={`chk-${s.id}`}
                          checked={isChecked}
                          onCheckedChange={() => handleToggleStudent(s.id)}
                        />
                        <label htmlFor={`chk-${s.id}`} className="min-w-0 flex-1 cursor-pointer">
                          <div className="font-medium text-sm truncate">{s.name}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {s.batch || "—"} · {s.phone || "no phone"}
                          </div>
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant={s.status === "continuing" ? "secondary" : "outline"} className="text-[10px] py-0 px-1.5">
                          {s.status === "continuing" ? "Active" : "Stopped"}
                        </Badge>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>

        {/* Composer and Preview (Right Col) */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-4 space-y-4">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-primary" /> Broadcast Composer
            </h2>

            <div className="space-y-1.5">
              <Label htmlFor="broadcast-message-area">Message Template</Label>
              <Textarea
                id="broadcast-message-area"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={7}
                placeholder="Write your announcement message here..."
              />
              <p className="text-[11px] text-muted-foreground">
                Use <code className="bg-muted px-1 py-0.5 rounded">{`{name}`}</code> for student name, and{" "}
                <code className="bg-muted px-1 py-0.5 rounded">{`{batch}`}</code> for student batch details.
              </p>
            </div>

            {/* Preview Block */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Live Message Preview {previewStudent && `(For: ${previewStudent.name})`}
              </Label>
              <div className="p-3 bg-emerald-50/20 border border-emerald-100 rounded-lg text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                {messagePreview}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2 pt-2 border-t">
              <Button
                style={{ background: "var(--gradient-vibes)" }}
                disabled={selectedIds.size === 0}
                onClick={handleSendBroadcast}
                className="w-full text-white cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 mr-2" /> Open WhatsApp Chats ({selectedIds.size})
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={selectedIds.size === 0}
                  onClick={handleCopyMessages}
                  title="Copy customized text for all selected students to clipboard"
                >
                  <ClipboardCopy className="w-3.5 h-3.5 mr-1.5" /> Copy List
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (confirm("Reset composer to the default announcement template?")) {
                      setMessage(DEFAULT_BROADCAST_TEMPLATE);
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
