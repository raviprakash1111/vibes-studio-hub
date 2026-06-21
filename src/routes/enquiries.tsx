import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useStudents } from "@/hooks/useStudents";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import {
  Search,
  Plus,
  MessageCircle,
  Edit,
  Trash2,
  UserPlus,
  MessageSquareText,
  Mail,
  Phone,
  Settings,
  X,
  Sparkles,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { getLocalString, setLocalString, getLocal, setLocal } from "@/lib/storage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Route = createFileRoute("/enquiries")({
  component: Enquiries,
  head: () => ({ meta: [{ title: "Enquiries & Leads — VIBES STUDIO" }] }),
});

type Enquiry = {
  id?: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  status: "new" | "contacted" | "converted" | "lost" | "active" | "not_active" | "previously_joined" | "not_interested" | "maybe" | "trial_class";
  source: "WhatsApp" | "Instagram" | "Walk-in" | "Website" | "Other";
  group_name?: string | null;
  created_at?: string;
  updated_at?: string;
};

const DEFAULT_WA_TEMPLATES = [
  {
    id: "default-1",
    name: "General Enquiry",
    text: "Dear Sir/Mam, thanks for reaching out to VIBES STUDIO. We received your enquiry about '{message}'.\n\n💃🕺 We offer 2 Free Demo Classes!\n\n📍 Location: https://maps.app.goo.gl/KsSVzf8koTTx4d6UA\n📞 Contact: 9490267816\n\nHow can we help you today?"
  },
  {
    id: "default-2",
    name: "Demo Class Follow-up",
    text: "Hi {name},\n\nHope you enjoyed your Free Demo Class at VIBES STUDIO! Let us know if you have any questions about the timings or fees.\n\nLooking forward to having you join us!"
  }
];

const WA_TEMPLATES_KEY = "enquiries-wa-templates-v4";

function Enquiries() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: students = [] } = useStudents();

  const getMatchedStudent = useMemo(() => {
    return (enqName: string, enqPhone: string) => {
      const cleanEnqPhone = enqPhone.replace(/\D/g, "");
      const cleanEnqName = enqName.trim().toLowerCase().replace(/\s+/g, "");

      return students.find((student) => {
        const cleanStudPhone = (student.phone || "").replace(/\D/g, "");
        const cleanStudName = (student.name || "").trim().toLowerCase().replace(/\s+/g, "");

        if (cleanEnqPhone && cleanEnqPhone.length >= 8 && cleanEnqPhone === cleanStudPhone) {
          return true;
        }

        if (cleanEnqName && cleanEnqName === cleanStudName) {
          return true;
        }

        return false;
      });
    };
  }, [students]);

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");

  // Dialog / Form State
  const [formOpen, setFormOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [formState, setFormState] = useState<Enquiry>({
    name: "",
    phone: "",
    email: "",
    message: "",
    status: "new",
    source: "WhatsApp",
    group_name: null,
  });

  // WhatsApp Template Dialog State
  const [templateOpen, setTemplateOpen] = useState(false);
  const [waTemplates, setWaTemplates] = useState<{id: string, name: string, text: string}[]>(() => {
    // Attempt to migrate old template if it exists
    const oldTemplate = getLocalString("enquiries-wa-template-v3", "");
    const defaults = oldTemplate && oldTemplate !== DEFAULT_WA_TEMPLATES[0].text 
      ? [{ id: "migrated", name: "My Template", text: oldTemplate }, ...DEFAULT_WA_TEMPLATES.slice(1)]
      : DEFAULT_WA_TEMPLATES;
      
    return getLocal<{id: string, name: string, text: string}[]>(WA_TEMPLATES_KEY, defaults);
  });
  const [editingTemplates, setEditingTemplates] = useState(waTemplates);

  // Import State
  const [importOpen, setImportOpen] = useState(false);
  const [rawPasteText, setRawPasteText] = useState("");
  const [importPreview, setImportPreview] = useState<
    Array<{ id: string; name: string; phone: string; email: string; message: string; source: string; checked: boolean }>
  >([]);

  // Queries
  const { data: enquiries = [], isLoading } = useQuery({
    queryKey: ["enquiries"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enquiries")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Mutations
  const saveMutation = useMutation({
    mutationFn: async (data: Enquiry) => {
      if (data.id) {
        const { error } = await supabase
          .from("enquiries")
          .update(data)
          .eq("id", data.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("enquiries").insert(data);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["enquiries"] });
      toast.success(editingEnquiry ? "Enquiry updated" : "Enquiry added");
      setFormOpen(false);
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to save enquiry");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("enquiries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["enquiries"] });
      toast.success("Enquiry deleted successfully");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to delete");
    },
  });

  const convertStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Enquiry["status"] }) => {
      const { error } = await supabase
        .from("enquiries")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["enquiries"] });
    },
  });

  const importMutation = useMutation({
    mutationFn: async (contacts: Enquiry[]) => {
      const { error } = await supabase.from("enquiries").insert(contacts);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["enquiries"] });
      toast.success("Successfully imported contacts!");
      setImportOpen(false);
      setImportPreview([]);
      setRawPasteText("");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to import contacts");
    },
  });

  // Client-side CSV Parser
  const handleCSVFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      try {
        const parsed = parseCSV(text);
        if (parsed.length === 0) {
          toast.error("No valid rows found in CSV");
          return;
        }
        setImportPreview(parsed.map((item, idx) => ({
          id: String(idx),
          name: item.name || "",
          phone: item.phone || "",
          email: item.email || "",
          message: item.message || "",
          source: item.source || "Other",
          checked: !!item.name
        })));
        toast.success(`Parsed ${parsed.length} row(s) from CSV`);
      } catch (err: any) {
        toast.error("Error parsing CSV: " + err.message);
      }
    };
    reader.readAsText(file);
  };

  const parseCSV = (text: string): any[] => {
    const lines = text.split(/\r?\n/);
    if (lines.length === 0) return [];

    // Parse header line
    const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, '').toLowerCase());

    const results = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let charIdx = 0; charIdx < line.length; charIdx++) {
        const char = line[charIdx];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          values.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      values.push(current.trim());

      const rowObj: any = {};
      headers.forEach((header, index) => {
        let val = values[index] || '';
        if (val.startsWith('"') && val.endsWith('"')) {
          val = val.substring(1, val.length - 1);
        }
        rowObj[header] = val;
      });

      const mapped: any = {
        name: rowObj.name || rowObj['full name'] || rowObj.fullname || '',
        phone: rowObj.phone || rowObj['phone number'] || rowObj.mobile || rowObj.contact || rowObj.number || '',
        email: rowObj.email || rowObj['email address'] || '',
        message: rowObj.message || rowObj.notes || rowObj.enquiry || rowObj.query || rowObj.details || '',
        source: rowObj.source || rowObj.channel || 'Other'
      };
      results.push(mapped);
    }
    return results;
  };

  // WhatsApp / Text Paste Parser
  const handleParseText = () => {
    if (!rawPasteText.trim()) {
      toast.error("Please paste some text first");
      return;
    }

    const lines = rawPasteText.split(/\n/);
    const parsed: any[] = [];

    lines.forEach((line, idx) => {
      const cleanLine = line.trim();
      if (!cleanLine) return;

      // Regex for phone numbers (e.g. 9876543210, +91 999 888 7777, etc.)
      const phoneRegex = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3,4}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
      const phoneMatch = cleanLine.match(phoneRegex);
      const phone = phoneMatch ? phoneMatch[0].trim() : "";

      // Regex for emails
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const emailMatch = cleanLine.match(emailRegex);
      const email = emailMatch ? emailMatch[0].trim() : "";

      let remainingText = cleanLine;
      if (phone) remainingText = remainingText.replace(phone, "");
      if (email) remainingText = remainingText.replace(email, "");

      // Clean up punctuation dividers
      remainingText = remainingText.replace(/^[:\-\s,|]+|[:\-\s,|]+$/g, "").trim();

      let name = remainingText;
      let message = "WhatsApp Import";

      const dividers = [" - ", " : ", " | ", " , "];
      for (const divider of dividers) {
        if (remainingText.includes(divider)) {
          const parts = remainingText.split(divider);
          name = parts[0].trim();
          message = parts.slice(1).join(divider).trim();
          break;
        }
      }

      name = name.replace(/^["'(\s]+|["')\s]+$/g, "").trim();

      if (!name && phone) {
        name = `Prospect (${phone.slice(-4)})`;
      }

      if (name || phone || email) {
        parsed.push({
          id: String(idx),
          name: name || "Unknown Name",
          phone: phone,
          email: email,
          message: message,
          source: "WhatsApp",
          checked: true
        });
      }
    });

    if (parsed.length === 0) {
      toast.error("No contacts could be parsed. Check the format.");
      return;
    }

    setImportPreview(parsed);
    toast.success(`Parsed ${parsed.length} potential contact(s)`);
  };

  // Save WhatsApp Template
  const handleSaveTemplates = () => {
    // Validate empty
    const valid = editingTemplates.filter(t => t.name.trim() && t.text.trim());
    if (valid.length === 0) {
      toast.error("Please add at least one valid template.");
      return;
    }
    setLocal(WA_TEMPLATES_KEY, valid);
    setWaTemplates(valid);
    setTemplateOpen(false);
    toast.success("WhatsApp templates saved");
  };

  // Open Add Dialog
  const handleAddClick = () => {
    setEditingEnquiry(null);
    setFormState({
      name: "",
      phone: "",
      email: "",
      message: "",
      status: "new",
      source: "WhatsApp",
      group_name: null,
    });
    setFormOpen(true);
  };

  // Open Edit Dialog
  const handleEditClick = (enq: Enquiry) => {
    setEditingEnquiry(enq);
    setFormState({ ...enq });
    setFormOpen(true);
  };

  // Submit Form
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) {
      toast.error("Name is required");
      return;
    }

    const cleanPhone = (formState.phone || "").replace(/\D/g, "");
    const cleanEmail = (formState.email || "").trim().toLowerCase();
    const cleanName = (formState.name || "").trim().toLowerCase();

    // Check for duplicates
    const isDuplicate = enquiries.some((enq: Enquiry) => {
      if (editingEnquiry && enq.id === editingEnquiry.id) return false;

      const enqPhone = (enq.phone || "").replace(/\D/g, "");
      const enqEmail = (enq.email || "").trim().toLowerCase();
      const enqName = (enq.name || "").trim().toLowerCase();

      if (cleanPhone && cleanPhone.length >= 8 && enqPhone === cleanPhone) return true;
      if (cleanEmail && enqEmail === cleanEmail) return true;
      if (!cleanPhone && !cleanEmail && cleanName && enqName === cleanName) return true;

      return false;
    });

    if (isDuplicate) {
      toast.error("A contact with this phone number, email, or exact name already exists.");
      return;
    }

    saveMutation.mutate(formState);
  };

  // Delete Enquiry Confirmation
  const handleDeleteClick = (id: string) => {
    if (confirm("Are you sure you want to delete this enquiry?")) {
      deleteMutation.mutate(id);
    }
  };

  // WhatsApp Auto Message Trigger
  const handleWhatsAppClick = (enq: Enquiry, templateText: string) => {
    const rawPhone = String(enq.phone || "").replace(/\D/g, "");
    if (!rawPhone) {
      toast.error("Phone number is required to send WhatsApp message");
      return;
    }
    const message = templateText
      .replace(/{name}/g, enq.name)
      .replace(/{message}/g, enq.message || "general enquiry");

    const url = `https://wa.me/${rawPhone}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");

    // Automatically update status to 'contacted' if it was 'new'
    if (enq.status === "new" && enq.id) {
      convertStatusMutation.mutate({ id: enq.id, status: "contacted" });
      toast.info("Lead status updated to 'Contacted'");
    }
  };

  // Convert to Registered Student Flow
  const handleConvertClick = async (enq: Enquiry) => {
    if (enq.id) {
      // Mark converted in Database
      await convertStatusMutation.mutateAsync({ id: enq.id, status: "converted" });
    }
    toast.success("Converting lead to student...");
    // Navigate with pre-filled state
    navigate({
      to: "/students/new",
      search: {
        name: enq.name,
        phone: enq.phone || "",
        notes: `Converted from lead. Original inquiry: ${enq.message || "None"}. Email: ${enq.email || "None"}. Source: ${enq.source}.`,
      },
    });
  };

  const uniqueGroups = useMemo(() => {
    const set = new Set<string>();
    enquiries.forEach((e: Enquiry) => {
      if (e.group_name) {
        set.add(e.group_name);
      }
    });
    return Array.from(set).sort();
  }, [enquiries]);

  // Statistics Computations
  const stats = useMemo(() => {
    const total = enquiries.length;
    const newCount = enquiries.filter((e: Enquiry) => e.status === "new").length;
    const contactedCount = enquiries.filter((e: Enquiry) => e.status === "contacted").length;
    const convertedCount = enquiries.filter((e: Enquiry) => e.status === "converted" || e.status === "active").length;

    return { total, newCount, contactedCount, convertedCount };
  }, [enquiries]);

  // Filtered Listings
  const filteredEnquiries = useMemo(() => {
    return enquiries
      .filter((e: Enquiry) => {
        if (!search.trim()) return true;
        const haystack = [e.name, e.phone, e.email, e.message].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(search.toLowerCase());
      })
      .filter((e: Enquiry) => {
        if (statusFilter === "all") return true;
        return e.status === statusFilter;
      })
      .filter((e: Enquiry) => {
        if (sourceFilter === "all") return true;
        return e.source === sourceFilter;
      })
      .filter((e: Enquiry) => {
        if (groupFilter === "all") return true;
        if (groupFilter === "unassigned") return !e.group_name;
        return e.group_name === groupFilter;
      });
  }, [enquiries, search, statusFilter, sourceFilter, groupFilter]);

  // Status Badge Mapper
  const statusBadge = (status: Enquiry["status"]) => {
    switch (status) {
      case "new":
        return <Badge className="bg-orange-500 hover:bg-orange-600 text-white">New</Badge>;
      case "contacted":
        return <Badge className="bg-blue-500 hover:bg-blue-600 text-white">Contacted</Badge>;
      case "active":
        return <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">Active / Joined</Badge>;
      case "not_active":
        return <Badge className="bg-slate-500 hover:bg-slate-600 text-white">Not Active</Badge>;
      case "previously_joined":
        return <Badge className="bg-purple-600 hover:bg-purple-700 text-white">Previously Joined</Badge>;
      case "not_interested":
        return <Badge className="bg-rose-600 hover:bg-rose-700 text-white">Not Interested</Badge>;
      case "maybe":
        return <Badge className="bg-amber-500 hover:bg-amber-600 text-white">Maybe</Badge>;
      case "trial_class":
        return <Badge className="bg-indigo-500 hover:bg-indigo-600 text-white">Demo / Trial Class</Badge>;
      case "converted":
        return <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">Converted</Badge>;
      case "lost":
        return <Badge className="bg-slate-400 hover:bg-slate-500 text-white">Closed / Lost</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  // Source Badge Mapper
  const sourceBadge = (source: Enquiry["source"]) => {
    switch (source) {
      case "WhatsApp":
        return <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50/50">WhatsApp</Badge>;
      case "Instagram":
        return <Badge variant="outline" className="border-pink-300 text-pink-700 bg-pink-50/50">Instagram</Badge>;
      case "Website":
        return <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50/50">Website</Badge>;
      case "Walk-in":
        return <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50/50">Walk-in</Badge>;
      default:
        return <Badge variant="outline" className="border-slate-300 text-slate-700 bg-slate-50/50">{source}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner / Header */}
      <div
        className="rounded-2xl p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
            <Sparkles className="w-6 h-6 animate-pulse" /> Enquiries & Leads
          </h1>
          <p className="opacity-90 mt-1">Manage prospective contacts, follow up via WhatsApp, and grow your studio.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="secondary" onClick={() => { setEditingTemplates(waTemplates); setTemplateOpen(true); }}>
            <MessageSquareText className="w-4 h-4 mr-1.5" /> WA Templates
          </Button>
          <Button variant="secondary" onClick={() => { setImportOpen(true); setImportPreview([]); setRawPasteText(""); }}>
            <Upload className="w-4 h-4 mr-1.5" /> Import Leads
          </Button>
          <Button variant="secondary" className="bg-white text-primary hover:bg-white/95" onClick={handleAddClick}>
            <Plus className="w-4 h-4 mr-1.5" /> Add Enquiry
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 flex flex-col justify-between">
          <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Total Enquiries</div>
          <div className="text-3xl font-extrabold mt-2 text-foreground">{stats.total}</div>
        </Card>
        <Card className="p-4 flex flex-col justify-between border-orange-200 bg-orange-50/10">
          <div className="text-xs text-orange-600 font-medium uppercase tracking-wider">New Leads</div>
          <div className="text-3xl font-extrabold mt-2 text-orange-600">{stats.newCount}</div>
        </Card>
        <Card className="p-4 flex flex-col justify-between border-blue-200 bg-blue-50/10">
          <div className="text-xs text-blue-600 font-medium uppercase tracking-wider">Followed Up</div>
          <div className="text-3xl font-extrabold mt-2 text-blue-600">{stats.contactedCount}</div>
        </Card>
        <Card className="p-4 flex flex-col justify-between border-emerald-200 bg-emerald-50/10">
          <div className="text-xs text-emerald-600 font-medium uppercase tracking-wider">Converted</div>
          <div className="text-3xl font-extrabold mt-2 text-emerald-600">{stats.convertedCount}</div>
        </Card>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name, phone, email, query details…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[170px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="new">New</SelectItem>
              <SelectItem value="contacted">Contacted</SelectItem>
              <SelectItem value="trial_class">Demo / Trial Class</SelectItem>
              <SelectItem value="maybe">Maybe</SelectItem>
              <SelectItem value="active">Active / Joined</SelectItem>
              <SelectItem value="previously_joined">Previously Joined</SelectItem>
              <SelectItem value="not_interested">Not Interested</SelectItem>
              <SelectItem value="not_active">Not Active</SelectItem>
              <SelectItem value="converted">Converted (Old)</SelectItem>
              <SelectItem value="lost">Closed / Lost (Old)</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sourceFilter} onValueChange={sourceFilter => setSourceFilter(sourceFilter)}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              <SelectItem value="WhatsApp">WhatsApp</SelectItem>
              <SelectItem value="Instagram">Instagram</SelectItem>
              <SelectItem value="Website">Website</SelectItem>
              <SelectItem value="Walk-in">Walk-in</SelectItem>
              <SelectItem value="Other">Other</SelectItem>
            </SelectContent>
          </Select>

          <Select value={groupFilter} onValueChange={setGroupFilter}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="Group" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Groups</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {uniqueGroups.map((g) => (
                <SelectItem key={g} value={g}>{g}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Main List */}
      <Card className="overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground">Loading enquiries...</div>
        ) : filteredEnquiries.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            No enquiries found. Click "Add Enquiry" to log a new lead or clear your filters.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredEnquiries.map((enq: Enquiry) => {
              const matchedStudent = getMatchedStudent(enq.name, enq.phone || "");
              return (
                <div
                  key={enq.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/30 transition-all"
                >
                  {/* Details Section */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {matchedStudent ? (
                        <Link
                          to="/students/$id"
                          params={{ id: matchedStudent.id }}
                          className="font-semibold text-lg text-primary hover:underline truncate"
                        >
                          {enq.name}
                        </Link>
                      ) : (
                        <span className="font-semibold text-lg text-foreground truncate">{enq.name}</span>
                      )}
                      <Select
                        value={enq.status}
                        onValueChange={(val: Enquiry["status"]) => {
                          if (enq.id) {
                            convertStatusMutation.mutate({ id: enq.id, status: val });
                            toast.success(`Moved ${enq.name} to status '${val}'`);
                          }
                        }}
                      >
                        <SelectTrigger className="h-fit w-fit p-0 border-none bg-transparent shadow-none hover:bg-muted/50 rounded focus:ring-0 focus:ring-offset-0 cursor-pointer">
                          <span>{statusBadge(enq.status)}</span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="new">New</SelectItem>
                          <SelectItem value="contacted">Contacted</SelectItem>
                          <SelectItem value="trial_class">Demo / Trial Class</SelectItem>
                          <SelectItem value="maybe">Maybe</SelectItem>
                          <SelectItem value="active">Active / Joined</SelectItem>
                          <SelectItem value="previously_joined">Previously Joined</SelectItem>
                          <SelectItem value="not_interested">Not Interested</SelectItem>
                          <SelectItem value="not_active">Not Active</SelectItem>
                          <SelectItem value="converted">Converted (Old)</SelectItem>
                          <SelectItem value="lost">Closed / Lost (Old)</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select
                        value={enq.group_name || "unassigned"}
                        onValueChange={(val: string) => {
                          if (val === "new-group") {
                            const newGroup = prompt(`Move ${enq.name} to new group name:`);
                            if (newGroup && newGroup.trim()) {
                              saveMutation.mutate({ ...enq, group_name: newGroup.trim() });
                            }
                          } else {
                            saveMutation.mutate({ ...enq, group_name: val === "unassigned" ? null : val });
                          }
                        }}
                      >
                        <SelectTrigger className="h-fit w-fit p-0 border-none bg-transparent shadow-none hover:bg-muted/50 rounded focus:ring-0 focus:ring-offset-0 cursor-pointer">
                          <Badge variant="outline" className="cursor-pointer border-blue-300 text-blue-700 bg-blue-50/50 hover:bg-blue-100/70 text-[11px] font-semibold">
                            {enq.group_name ? `Group: ${enq.group_name}` : "No Group"}
                          </Badge>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">No Group (Unassigned)</SelectItem>
                          {uniqueGroups.map((g) => (
                            <SelectItem key={g} value={g}>{g}</SelectItem>
                          ))}
                          <SelectItem value="new-group" className="text-primary font-bold">
                            + Move to New Group...
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {matchedStudent && (
                        <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium">
                          Registered Student
                        </Badge>
                      )}
                      {sourceBadge(enq.source)}
                    </div>
                    {enq.message && (
                      <p className="text-sm text-muted-foreground line-clamp-2 italic bg-muted/20 p-2.5 rounded-lg border border-border/40">
                        "{enq.message}"
                      </p>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground pt-1">
                      {enq.phone && (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-muted-foreground" /> {enq.phone}
                        </span>
                      )}
                      {enq.email && (
                        <span className="flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-muted-foreground" /> {enq.email}
                        </span>
                      )}
                      {enq.created_at && (
                        <span className="flex items-center gap-1 ml-auto sm:ml-0 text-[11px]">
                          Received: {new Date(enq.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions Buttons */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {waTemplates.length === 1 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                        title="Send WhatsApp Message"
                        onClick={() => handleWhatsAppClick(enq, waTemplates[0].text)}
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="ml-1.5 hidden md:inline">WhatsApp</span>
                      </Button>
                    ) : (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                            title="Send WhatsApp Message"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span className="ml-1.5 hidden md:inline">WhatsApp</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">Select Template</div>
                          {waTemplates.map(t => (
                            <DropdownMenuItem key={t.id} onClick={() => handleWhatsAppClick(enq, t.text)} className="cursor-pointer">
                              {t.name}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}

                    {!matchedStudent && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-primary/40 text-primary hover:bg-primary/5"
                        title="Convert to Registered Student"
                        onClick={() => handleConvertClick(enq)}
                      >
                        <UserPlus className="w-4 h-4" />
                        <span className="ml-1.5 hidden md:inline">Convert</span>
                      </Button>
                    )}

                    <Button
                      variant="ghost"
                      size="icon"
                      title="Edit Lead"
                      onClick={() => handleEditClick(enq)}
                    >
                      <Edit className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete Enquiry"
                      onClick={() => handleDeleteClick(enq.id!)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive/80 hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Add / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingEnquiry ? "Edit Enquiry / Contact" : "Add Enquiry / Save Contact"}</DialogTitle>
            <DialogDescription>
              {editingEnquiry
                ? "Modify the lead information and status below."
                : "Fill out the contact details to log a new enquiry."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-1">
              <Label htmlFor="lead-name">Name *</Label>
              <Input
                id="lead-name"
                value={formState.name}
                onChange={(e) => setFormState((f) => ({ ...f, name: e.target.value }))}
                placeholder="Prospect full name"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="lead-phone">Phone</Label>
                <Input
                  id="lead-phone"
                  value={formState.phone}
                  onChange={(e) => setFormState((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="e.g. 9876543210"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lead-email">Email</Label>
                <Input
                  id="lead-email"
                  type="email"
                  value={formState.email}
                  onChange={(e) => setFormState((f) => ({ ...f, email: e.target.value }))}
                  placeholder="name@email.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Source</Label>
                <Select
                  value={formState.source}
                  onValueChange={(v: any) => setFormState((f) => ({ ...f, source: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                    <SelectItem value="Instagram">Instagram</SelectItem>
                    <SelectItem value="Website">Website</SelectItem>
                    <SelectItem value="Walk-in">Walk-in</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Status</Label>
                <Select
                  value={formState.status}
                  onValueChange={(v: any) => setFormState((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="contacted">Contacted</SelectItem>
                    <SelectItem value="trial_class">Demo / Trial Class</SelectItem>
                    <SelectItem value="maybe">Maybe</SelectItem>
                    <SelectItem value="active">Active / Joined</SelectItem>
                    <SelectItem value="previously_joined">Previously Joined</SelectItem>
                    <SelectItem value="not_interested">Not Interested</SelectItem>
                    <SelectItem value="not_active">Not Active</SelectItem>
                    <SelectItem value="converted">Converted (Old)</SelectItem>
                    <SelectItem value="lost">Closed / Lost (Old)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="lead-group">Group Name (e.g. Summer Camp, Weekend Batch)</Label>
              <Input
                id="lead-group"
                value={formState.group_name || ""}
                onChange={(e) => setFormState((f) => ({ ...f, group_name: e.target.value || null }))}
                placeholder="Unassigned"
                list="existing-groups"
              />
              <datalist id="existing-groups">
                {uniqueGroups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <Label htmlFor="lead-message">Enquiry Message / Notes</Label>
              <Textarea
                id="lead-message"
                value={formState.message}
                onChange={(e) => setFormState((f) => ({ ...f, message: e.target.value }))}
                placeholder="What details did they ask for? e.g. Hip Hop class fee, evening timings"
                rows={3}
              />
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" style={{ background: "var(--gradient-vibes)" }} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Saving..." : "Save Contact"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Template Dialog */}
      <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-emerald-600" /> WhatsApp Templates
            </DialogTitle>
            <DialogDescription>
              Configure auto-message templates for quick responses.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2 max-h-[60vh] overflow-y-auto pr-2">
            {editingTemplates.map((t, idx) => (
              <Card key={t.id} className="p-3 border-emerald-100 bg-emerald-50/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Input 
                    value={t.name} 
                    onChange={(e) => {
                      const updated = [...editingTemplates];
                      updated[idx].name = e.target.value;
                      setEditingTemplates(updated);
                    }}
                    placeholder="Template Name (e.g. Follow Up)"
                    className="h-8 font-semibold text-emerald-900 border-emerald-200 w-full md:w-1/2"
                  />
                  {editingTemplates.length > 1 && (
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8 text-destructive hover:bg-destructive/10 shrink-0"
                      onClick={() => {
                        const updated = editingTemplates.filter(item => item.id !== t.id);
                        setEditingTemplates(updated);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
                <Textarea
                  value={t.text}
                  onChange={(e) => {
                    const updated = [...editingTemplates];
                    updated[idx].text = e.target.value;
                    setEditingTemplates(updated);
                  }}
                  rows={3}
                  className="text-sm"
                  placeholder="Template content here..."
                />
              </Card>
            ))}
            
            <Button 
              variant="outline" 
              className="w-full border-dashed border-emerald-300 text-emerald-700 hover:bg-emerald-50"
              onClick={() => {
                setEditingTemplates([...editingTemplates, {
                  id: "tpl-" + Date.now(),
                  name: "New Template",
                  text: "Hi {name}, "
                }]);
              }}
            >
              <Plus className="w-4 h-4 mr-2" /> Add Another Template
            </Button>
            
            <p className="text-xs text-muted-foreground px-1">
              Variables: <code className="bg-muted px-1 py-0.5 rounded">{`{name}`}</code> and <code className="bg-muted px-1 py-0.5 rounded">{`{message}`}</code>
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t mt-4">
              <Button variant="outline" onClick={() => setTemplateOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSaveTemplates} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                Save Templates
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5 text-primary" /> Import Contacts / Leads
            </DialogTitle>
            <DialogDescription>
              Bulk upload enquiries from an Excel/CSV file or parse contacts copied from WhatsApp chats.
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="csv" className="w-full mt-2">
            <TabsList className="grid w-full grid-cols-2 mb-4">
              <TabsTrigger value="csv">Excel / CSV File</TabsTrigger>
              <TabsTrigger value="text">WhatsApp / Text Paste</TabsTrigger>
            </TabsList>

            <TabsContent value="csv" className="space-y-4">
              <div className="border border-dashed border-border p-6 rounded-lg text-center bg-muted/20 space-y-3">
                <Upload className="w-8 h-8 text-muted-foreground mx-auto" />
                <div>
                  <Label htmlFor="csv-file-upload" className="cursor-pointer font-medium text-primary hover:underline">
                    Click to select CSV File
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">Accepts .csv text files</p>
                </div>
                <Input
                  id="csv-file-upload"
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={handleCSVFileChange}
                />
              </div>

              <Card className="p-3 bg-muted/30 border text-xs space-y-1">
                <div className="font-semibold text-foreground">Expected CSV Column Headers:</div>
                <p className="text-muted-foreground">
                  <code className="bg-muted px-1 py-0.5 rounded text-[11px] font-mono">Name, Phone, Email, Message, Source</code>
                </p>
                <p className="text-muted-foreground pt-1">
                  Headers are case-insensitive. Column headers like <code className="bg-muted px-1 py-0.5 rounded text-[11px] font-mono">Full Name</code>, <code className="bg-muted px-1 py-0.5 rounded text-[11px] font-mono">Mobile</code>, and <code className="bg-muted px-1 py-0.5 rounded text-[11px] font-mono">Notes</code> are also auto-mapped.
                </p>
              </Card>
            </TabsContent>

            <TabsContent value="text" className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="text-paste-area">Paste Chat History or Contacts List</Label>
                <Textarea
                  id="text-paste-area"
                  placeholder="Example:&#10;John Doe: 9876543210 - interested in hip hop&#10;Jane: +91 9999988888 (jane@mail.com)"
                  value={rawPasteText}
                  onChange={(e) => setRawPasteText(e.target.value)}
                  rows={6}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Each line should contain a name and a phone number or email. Commas, colons, or dashes will be used to split Name from Enquiry Message automatically.
                </p>
              </div>
              <div className="flex justify-end">
                <Button size="sm" onClick={handleParseText} style={{ background: "var(--gradient-vibes)" }}>
                  Parse Paste Text
                </Button>
              </div>
            </TabsContent>
          </Tabs>

          {/* Interactive Preview Section */}
          {importPreview.length > 0 && (
            <div className="space-y-3 mt-4 border-t pt-4">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <Label className="font-semibold text-sm">Preview Parsed Leads ({importPreview.length})</Label>
                <div className="text-xs text-muted-foreground">Review parsed info before importing</div>
              </div>
              <div className="max-h-[260px] overflow-y-auto border rounded-lg divide-y divide-border">
                {importPreview.map((item, idx) => (
                  <div key={item.id} className="p-3 flex items-start gap-3 bg-card hover:bg-muted/10">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      className="mt-2.5 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                      onChange={(e) => {
                        const updated = [...importPreview];
                        updated[idx].checked = e.target.checked;
                        setImportPreview(updated);
                      }}
                    />
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 flex-1">
                      <div>
                        <Label className="text-[10px] text-muted-foreground mb-0.5 block">Name</Label>
                        <Input
                          value={item.name}
                          placeholder="Name"
                          className="h-8 text-xs"
                          onChange={(e) => {
                            const updated = [...importPreview];
                            updated[idx].name = e.target.value;
                            setImportPreview(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground mb-0.5 block">Phone</Label>
                        <Input
                          value={item.phone}
                          placeholder="Phone"
                          className="h-8 text-xs"
                          onChange={(e) => {
                            const updated = [...importPreview];
                            updated[idx].phone = e.target.value;
                            setImportPreview(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground mb-0.5 block">Email</Label>
                        <Input
                          value={item.email}
                          placeholder="Email"
                          className="h-8 text-xs"
                          onChange={(e) => {
                            const updated = [...importPreview];
                            updated[idx].email = e.target.value;
                            setImportPreview(updated);
                          }}
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground mb-0.5 block">Enquiry / Notes</Label>
                        <Input
                          value={item.message}
                          placeholder="Notes"
                          className="h-8 text-xs"
                          onChange={(e) => {
                            const updated = [...importPreview];
                            updated[idx].message = e.target.value;
                            setImportPreview(updated);
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setImportPreview([])}>Clear Preview</Button>
                <Button
                  size="sm"
                  style={{ background: "var(--gradient-vibes)" }}
                  disabled={importMutation.isPending || !importPreview.some(p => p.checked)}
                  onClick={() => {
                    const selected = importPreview
                      .filter(p => p.checked && p.name.trim())
                      .map(p => ({
                        name: p.name,
                        phone: p.phone,
                        email: p.email,
                        message: p.message,
                        source: (p.source as any) || "Other",
                        status: "new" as const
                      }));

                    const seenPhones = new Set();
                    const seenEmails = new Set();

                    const nonDuplicates = selected.filter(newEnq => {
                      const cleanPhone = (newEnq.phone || "").replace(/\D/g, "");
                      const cleanEmail = (newEnq.email || "").trim().toLowerCase();
                      const cleanName = (newEnq.name || "").trim().toLowerCase();
                      
                      if (cleanPhone && cleanPhone.length >= 8) {
                        if (seenPhones.has(cleanPhone)) return false;
                        seenPhones.add(cleanPhone);
                      }
                      if (cleanEmail) {
                        if (seenEmails.has(cleanEmail)) return false;
                        seenEmails.add(cleanEmail);
                      }

                      const exists = enquiries.some((enq: Enquiry) => {
                        const enqPhone = (enq.phone || "").replace(/\D/g, "");
                        const enqEmail = (enq.email || "").trim().toLowerCase();
                        const enqName = (enq.name || "").trim().toLowerCase();
                        
                        if (cleanPhone && cleanPhone.length >= 8 && enqPhone === cleanPhone) return true;
                        if (cleanEmail && enqEmail === cleanEmail) return true;
                        if (!cleanPhone && !cleanEmail && cleanName && enqName === cleanName) return true;
                        
                        return false;
                      });
                      
                      return !exists;
                    });

                    if (nonDuplicates.length === 0 && selected.length > 0) {
                      toast.error("All selected contacts already exist in your enquiries.");
                      return;
                    }
                    
                    if (nonDuplicates.length < selected.length) {
                      toast.info(`Skipped ${selected.length - nonDuplicates.length} duplicate contacts.`);
                    }

                    if (nonDuplicates.length > 0) {
                      importMutation.mutate(nonDuplicates);
                    }
                  }}
                >
                  {importMutation.isPending ? "Importing..." : `Import ${importPreview.filter(p => p.checked).length} Contact(s)`}
                </Button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t pt-3 mt-2">
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
