"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Plus,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCan } from "@/hooks/use-can";
import { logBusinessActivity } from "@/lib/scaleora/workspace-setup";
import type { Appointment, Contact } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AppointmentWithContact = Appointment & {
  contacts?: { name: string | null; phone: string } | null;
};

export default function AppointmentsPage() {
  return (
    <Suspense fallback={null}>
      <AppointmentsPageInner />
    </Suspense>
  );
}

function AppointmentsPageInner() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const { user, accountId } = useAuth();
  const canEdit = useCan("send-messages");

  const [appointments, setAppointments] = useState<AppointmentWithContact[]>([]);
  const [contacts, setContacts] = useState<Pick<Contact, "id" | "name" | "phone">[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "scheduled" | "completed" | "cancelled">("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [contactId, setContactId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    const [aptRes, contactRes] = await Promise.all([
      supabase
        .from("appointments")
        .select("*, contacts(name, phone)")
        .eq("account_id", accountId)
        .order("scheduled_at", { ascending: true }),
      supabase
        .from("contacts")
        .select("id, name, phone")
        .eq("account_id", accountId)
        .order("name", { ascending: true })
        .limit(200),
    ]);
    setAppointments((aptRes.data ?? []) as AppointmentWithContact[]);
    setContacts((contactRes.data ?? []) as Pick<Contact, "id" | "name" | "phone">[]);
    setLoading(false);
  }, [accountId, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (searchParams.get("new") === "1" && canEdit) {
      setDialogOpen(true);
    }
  }, [searchParams, canEdit]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !title.trim() || !scheduledAt) return;
    setSaving(true);
    const { error } = await supabase.from("appointments").insert({
      account_id: accountId,
      contact_id: contactId || null,
      assigned_user_id: user?.id ?? null,
      title: title.trim(),
      scheduled_at: new Date(scheduledAt).toISOString(),
      duration_minutes: Math.max(5, Number(durationMinutes) || 30),
      location: location.trim() || null,
      notes: notes.trim() || null,
      status: "scheduled",
    });

    if (error) {
      toast.error(error.message);
      setSaving(false);
      return;
    }

    await logBusinessActivity(supabase, {
      accountId,
      actorUserId: user?.id,
      contactId: contactId || null,
      eventType: "appointment_booked",
      title: `Appointment booked: ${title.trim()}`,
      description: new Date(scheduledAt).toLocaleString(),
    });

    toast.success("Appointment scheduled");
    setTitle("");
    setContactId("");
    setScheduledAt("");
    setLocation("");
    setNotes("");
    setDialogOpen(false);
    setSaving(false);
    loadData();
  };

  const updateStatus = async (id: string, status: "completed" | "cancelled") => {
    const { error } = await supabase
      .from("appointments")
      .update({ status })
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Marked as ${status}`);
    loadData();
  };

  const visible = appointments.filter((a) =>
    filter === "all" ? true : a.status === filter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Appointments & Follow-up Schedule
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage client bookings, consultations, site visits, and scheduled follow-ups.
          </p>
        </div>

        <Button onClick={() => setDialogOpen(true)} disabled={!canEdit}>
          <Plus className="mr-1.5 size-4" />
          Book Appointment
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "scheduled", "completed", "cancelled"] as const).map((tab) => (
          <Button
            key={tab}
            variant={filter === tab ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(tab)}
            className="capitalize"
          >
            {tab}
          </Button>
        ))}
      </div>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="size-4 text-primary" />
            Schedule ({visible.length})
          </CardTitle>
          <CardDescription>
            Upcoming and past appointments across your workspace
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No appointments match this filter.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {visible.map((apt) => (
                <div
                  key={apt.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {apt.title}
                      </span>
                      <Badge
                        variant={
                          apt.status === "completed"
                            ? "secondary"
                            : apt.status === "cancelled"
                              ? "destructive"
                              : "default"
                        }
                        className="capitalize text-[11px]"
                      >
                        {apt.status}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {new Date(apt.scheduled_at).toLocaleString()} ({apt.duration_minutes}m)
                      </span>
                      {apt.contacts && (
                        <span>
                          Customer: {apt.contacts.name || apt.contacts.phone}
                        </span>
                      )}
                      {apt.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" />
                          {apt.location}
                        </span>
                      )}
                    </div>
                    {apt.notes && (
                      <p className="text-xs text-muted-foreground">{apt.notes}</p>
                    )}
                  </div>

                  {canEdit && apt.status === "scheduled" && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateStatus(apt.id, "completed")}
                      >
                        <CheckCircle2 className="mr-1 size-3.5 text-emerald-500" />
                        Complete
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => updateStatus(apt.id, "cancelled")}
                      >
                        <XCircle className="mr-1 size-3.5 text-destructive" />
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Book Appointment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="apt-title">Title</Label>
              <Input
                id="apt-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Initial Consultation / Site Visit"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-contact">Lead / Customer (optional)</Label>
              <select
                id="apt-contact"
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-muted px-2.5 text-sm text-foreground outline-none focus:border-primary"
              >
                <option value="">— No customer linked —</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || c.phone} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="apt-date">Date & Time</Label>
                <Input
                  id="apt-date"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="apt-duration">Duration (min)</Label>
                <Input
                  id="apt-duration"
                  type="number"
                  min={5}
                  max={1440}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-loc">Location / Meeting Link</Label>
              <Input
                id="apt-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Clinic Room 2 / Site / Google Meet"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="apt-notes">Notes</Label>
              <Textarea
                id="apt-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save Appointment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
