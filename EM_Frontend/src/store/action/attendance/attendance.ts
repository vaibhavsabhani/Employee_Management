import { BASE_URL } from "@/src/constant/constant";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { prepareHeaders } from "@/src/lib/api/prepareHeaders";

export const attendanceApi = createApi({
  reducerPath: "attendanceApi",
  baseQuery: fetchBaseQuery({ baseUrl: BASE_URL, prepareHeaders }),
  endpoints: (builder) => ({
    getAttendance: builder.query({
      query: (params) => ({ url: "/attendance", method: "GET", params }),
    }),
    getEmployeeMonthlyAttendance: builder.query({
      query: ({ employeeId, month }: { employeeId: string; month: string }) => ({
        url: `/attendance/${employeeId}/monthly`,
        method: "GET",
        params: { month },
      }),
    }),
    getMyAttendance: builder.query({
      query: (params) => ({ url: "/attendance/me", method: "GET", params }),
    }),
    markAttendance: builder.mutation({
      query: (body: { employeeId: string; date: string; statusId: number; notes?: string }) => ({
        url: "/attendance/mark",
        method: "POST",
        body,
      }),
    }),
    updateAttendance: builder.mutation({
      query: ({ id, ...body }: { id: string; statusId?: number; notes?: string; isActive?: boolean }) => ({
        url: `/attendance/${id}`,
        method: "PATCH",
        body,
      }),
    }),
    bulkAttendance: builder.mutation({
      query: (body: { date: string; employeeIds: string[]; statusId?: number; notes?: string }) => ({
        url: "/attendance/bulk",
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useLazyGetAttendanceQuery,
  useLazyGetEmployeeMonthlyAttendanceQuery,
  useMarkAttendanceMutation,
  useLazyGetMyAttendanceQuery,
  useBulkAttendanceMutation,
  useUpdateAttendanceMutation,
} = attendanceApi;
