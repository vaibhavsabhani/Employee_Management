"use client";

import { useParams } from "next/navigation";
import AttendanceEmployeeDetails from "../AttendanceEmployeeDetails";

export default function EmployeeAttendancePage() {
  const params = useParams<{ employeeId: string }>();
  return <AttendanceEmployeeDetails employeeId={params.employeeId} />;
}
