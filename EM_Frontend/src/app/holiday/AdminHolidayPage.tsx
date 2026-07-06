"use client";

import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ColumnDef } from "@tanstack/react-table";
import {
  CalendarOff,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";

import { DataTable } from "@/src/components/custom/DataTable";
import { PageHeader } from "@/src/components/custom/PageHeader";
import { Toast } from "@/src/components/custom/Toast";
import { ConfirmDialog } from "@/src/components/custom/ConfirmDialog";
import { NotesCell } from "@/src/components/custom/NotesCell";
import DateInput from "@/src/components/custom/DateInput";
import { InputField } from "@/src/components/form/InputField";
import { TextareaField } from "@/src/components/form/TextareaField";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/src/components/ui/card";
import { Checkbox } from "@/src/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Form } from "@/src/components/ui/form";
import { WEEKDAY_OPTIONS } from "@/src/constant/constant";
import usePaginatedQuery from "@/src/hooks/usePagination";
import { holidaySchema, HolidayFormValues } from "@/src/schema/holiday.schema";
import {
  useAddHolidayMutation,
  useDeleteHolidayMutation,
  useGetWeeklyOffQuery,
  useLazyGetHolidaysQuery,
  useSetWeeklyOffMutation,
  useUpdateHolidayMutation,
} from "@/src/store/action/holiday/holiday";

type Holiday = {
  id: string;
  name: string;
  date: string;
  description?: string | null;
};

const AdminHolidayPage = () => {
  const [getHolidays] = useLazyGetHolidaysQuery();
  const [addHoliday, { isLoading: isAdding }] = useAddHolidayMutation();
  const [updateHoliday, { isLoading: isUpdating }] = useUpdateHolidayMutation();
  const [deleteHoliday] = useDeleteHolidayMutation();
  const { data: weeklyOffData } = useGetWeeklyOffQuery(undefined);
  const [setWeeklyOff, { isLoading: isSavingWeeklyOff }] = useSetWeeklyOffMutation();

  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Holiday | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (weeklyOffData?.data) setSelectedDays(weeklyOffData.data);
  }, [weeklyOffData]);

  const form = useForm<HolidayFormValues>({
    resolver: zodResolver(holidaySchema),
    defaultValues: { name: "", date: "", description: "" },
  });

  const fetchHolidays = useCallback(
    async ({ page, limit }: any) => getHolidays({ page, limit }).unwrap(),
    [getHolidays],
  );

  const transformResponse = useCallback(
    (res: any) => ({ data: res?.data || [], total: res?.total || 0 }),
    [],
  );

  const {
    data,
    loading,
    page,
    nextPage,
    prevPage,
    canNext,
    canPrev,
    totalPages,
    total,
    limit,
    setLimit,
    refetch,
  } = usePaginatedQuery(fetchHolidays, { transformResponse });

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSaveWeeklyOff = async () => {
    try {
      const res = await setWeeklyOff({ days: selectedDays }).unwrap();
      Toast(res);
    } catch (err: any) {
      Toast({ error: err }, "error");
    }
  };

  const openAddDialog = () => {
    setEditingHoliday(null);
    form.reset({ name: "", date: "", description: "" });
    setDialogOpen(true);
  };

  const openEditDialog = (holiday: Holiday) => {
    setEditingHoliday(holiday);
    form.reset({
      name: holiday.name,
      date: holiday.date,
      description: holiday.description ?? "",
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: HolidayFormValues) => {
    try {
      const res = editingHoliday
        ? await updateHoliday({ id: editingHoliday.id, ...values }).unwrap()
        : await addHoliday(values).unwrap();
      Toast(res);
      setDialogOpen(false);
      refetch();
    } catch (err: any) {
      Toast({ error: err }, "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await deleteHoliday(deleteTarget.id).unwrap();
      Toast(res);
      setDeleteTarget(null);
      refetch();
    } catch (err: any) {
      Toast({ error: err }, "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      accessorKey: "name",
      header: "Holiday",
      cell: ({ row }) => (
        <p className="font-medium text-sm">{row.original.name}</p>
      ),
    },
    {
      accessorKey: "date",
      header: "Date",
      cell: ({ row }) =>
        new Date(row.original.date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
    },
    {
      id: "day",
      header: "Day",
      cell: ({ row }) =>
        new Date(row.original.date).toLocaleDateString("en-IN", {
          weekday: "long",
        }),
    },
    {
      accessorKey: "description",
      header: "Description",
      cell: ({ row }) => (
        <NotesCell notes={row.original.description} title="Holiday Notes" />
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs"
            onClick={() => openEditDialog(row.original)}
          >
            <Pencil className="size-3.5" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-xs border-btn-reject-ring text-btn-reject-fg hover:bg-btn-reject-hover"
            onClick={() => setDeleteTarget(row.original)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Holiday Management"
        description="Define the weekly off day and one-off holidays for the company."
        action={
          <Button onClick={openAddDialog} className="gap-2">
            <Plus className="size-4" />
            Add Holiday
          </Button>
        }
      />

      <Card className="border-slate-200 dark:border-slate-700 shadow-sm">
        <CardHeader className="border-b border-slate-100 dark:border-slate-700 pb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 rounded-lg">
              <CalendarOff className="size-5" />
            </div>
            <CardTitle className="text-lg font-semibold">
              Weekly Off Days
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          <p className="text-sm text-muted-foreground">
            Employees will not be marked absent and cannot clock in on these
            days every week.
          </p>
          <div className="flex flex-wrap gap-3">
            {WEEKDAY_OPTIONS.map((day) => (
              <label
                key={day.value}
                className="flex items-center gap-2 rounded-lg border border-input px-3 py-2 text-sm font-medium cursor-pointer select-none"
              >
                <Checkbox
                  checked={selectedDays.includes(day.value)}
                  onCheckedChange={() => toggleDay(day.value)}
                />
                {day.label}
              </label>
            ))}
          </div>
          <Button
            onClick={handleSaveWeeklyOff}
            disabled={isSavingWeeklyOff}
            className="gap-2 h-9"
          >
            {isSavingWeeklyOff ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Save Weekly Off
          </Button>
        </CardContent>
      </Card>

      <DataTable
        columns={columns}
        data={data}
        loading={loading}
        onNext={nextPage}
        onPrev={prevPage}
        canNext={canNext}
        canPrev={canPrev}
        page={page}
        total={totalPages}
        totalRecords={total}
        limit={limit}
        setLimit={setLimit}
        showExtraHeader={["pageHeading"]}
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingHoliday ? "Edit Holiday" : "Add Holiday"}
            </DialogTitle>
          </DialogHeader>

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-4"
            >
              <InputField
                control={form.control}
                name="name"
                label="Holiday Name"
                required
                placeholder="e.g. Diwali"
              />
              <DateInput
                control={form.control}
                name="date"
                label="Date"
                isRequired
              />
              <TextareaField
                control={form.control}
                name="description"
                label="Description (optional)"
                placeholder="Any additional details..."
                rows={3}
              />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isAdding || isUpdating} className="gap-2">
                  {(isAdding || isUpdating) && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  {editingHoliday ? "Save Changes" : "Add Holiday"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Remove this holiday?"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" will no longer be treated as a holiday.`
            : undefined
        }
        icon={<Trash2 className="size-5" />}
        confirmLabel={isDeleting ? "Removing..." : "Yes, Remove"}
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleDelete}
      />
    </div>
  );
};

export default AdminHolidayPage;
