import { BASE_URL } from "@/src/constant/constant";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { prepareHeaders } from "@/src/lib/api/prepareHeaders";

export const holidayApi = createApi({
  reducerPath: "holidayApi",
  baseQuery: fetchBaseQuery({ baseUrl: BASE_URL, prepareHeaders }),
  endpoints: (builder) => ({
    getHolidays: builder.query({
      query: (params) => ({ url: "/holidays", method: "GET", params }),
    }),

    addHoliday: builder.mutation({
      query: (body) => ({ url: "/holidays", method: "POST", body }),
    }),

    updateHoliday: builder.mutation({
      query: ({ id, ...body }: { id: string; [key: string]: any }) => ({
        url: `/holidays/${id}`,
        method: "PATCH",
        body,
      }),
    }),

    deleteHoliday: builder.mutation({
      query: (id: string) => ({ url: `/holidays/${id}`, method: "DELETE" }),
    }),

    getWeeklyOff: builder.query({
      query: () => ({ url: "/holidays/weekly-off", method: "GET" }),
    }),

    setWeeklyOff: builder.mutation({
      query: (body: { days: number[] }) => ({
        url: "/holidays/weekly-off",
        method: "PUT",
        body,
      }),
    }),
  }),
});

export const {
  useLazyGetHolidaysQuery,
  useGetHolidaysQuery,
  useAddHolidayMutation,
  useUpdateHolidayMutation,
  useDeleteHolidayMutation,
  useGetWeeklyOffQuery,
  useSetWeeklyOffMutation,
} = holidayApi;
