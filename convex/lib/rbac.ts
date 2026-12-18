export type ToolCategory =
  | "power_tools"
  | "garden"
  | "kitchen"
  | "camping"
  | "other";

export type ToolCondition = "like_new" | "good" | "fair";
export type ToolStatus = "available" | "on_loan" | "archived";
export type LoanStatus = "pending" | "approved" | "declined" | "returned";
export type UserRole = "admin" | "user";

export interface AuthUserLike {
  _id: string;
  role: UserRole;
}

export interface PublicTool<TId = string> {
  _id: TId;
  name: string;
  category: ToolCategory;
}

export interface ToolRecordLike<TId = string> {
  _id: TId;
  name: string;
  category: ToolCategory;
  status: ToolStatus;
  ownerId?: string;
  condition?: ToolCondition;
  description?: string;
  createdAt?: number;
  updatedAt?: number;
}

/**
 * Strips all owner PII, internal metadata, and unavailable items for the public board.
 */
export function toPublicTool<TId = string>(
  tool: ToolRecordLike<TId>,
): PublicTool<TId> | null {
  if (tool.status !== "available") {
    return null;
  }
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
  };
}

/**
 * Filters and projects tools down to strictly { _id, name, category } for unauthenticated views.
 */
export function sanitizePublicTools<TId = string>(
  tools: ReadonlyArray<ToolRecordLike<TId>>,
): Array<PublicTool<TId>> {
  const result: Array<PublicTool<TId>> = [];
  for (const tool of tools) {
    const publicTool = toPublicTool(tool);
    if (publicTool !== null) {
      result.push(publicTool);
    }
  }
  return result;
}

export function assertAuthenticated<T>(
  user: T | null | undefined,
): asserts user is T {
  if (user === null || user === undefined) {
    throw new Error("Unauthorized: authentication required.");
  }
}

export function assertAdmin(user: AuthUserLike): void {
  if (user.role !== "admin") {
    throw new Error("Forbidden: admin role required.");
  }
}

export function assertCanMutateTool(
  user: AuthUserLike,
  toolOwnerId: string,
): void {
  if (toolOwnerId !== user._id) {
    throw new Error("Forbidden: only the tool owner can edit this listing.");
  }
}

export function assertCanDeleteTool(
  user: AuthUserLike,
  toolOwnerId: string,
): void {
  if (toolOwnerId !== user._id && user.role !== "admin") {
    throw new Error(
      "Forbidden: only the tool owner or an admin can remove this listing.",
    );
  }
}

export function assertCanRequestBorrow(
  user: AuthUserLike,
  tool: { ownerId: string; status: string },
): void {
  if (tool.ownerId === user._id) {
    throw new Error("Cannot borrow your own tool.");
  }
  if (tool.status !== "available") {
    throw new Error("Tool is not currently available for borrowing.");
  }
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoCalendarDate(value: string, label: string): void {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    throw new Error(`${label} must use YYYY-MM-DD format.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error(`${label} is not a valid calendar date.`);
  }
}

export function validateBorrowDateRange(
  startDate: string,
  endDate: string,
): void {
  parseIsoCalendarDate(startDate, "Start date");
  parseIsoCalendarDate(endDate, "Return date");
  if (startDate > endDate) {
    throw new Error("Return date must be on or after start date.");
  }
}

export function assertCanRespondToLoan(
  user: AuthUserLike,
  loan: { ownerId: string; status: string },
): void {
  if (loan.ownerId !== user._id) {
    throw new Error("Forbidden: only the tool owner can respond to this request.");
  }
  if (loan.status !== "pending") {
    throw new Error("Only pending loan requests can be approved or declined.");
  }
}

export function assertCanMarkLoanReturned(
  user: AuthUserLike,
  loan: { ownerId: string; status: string },
): void {
  if (loan.ownerId !== user._id && user.role !== "admin") {
    throw new Error(
      "Forbidden: only the tool owner or an admin can mark this loan returned.",
    );
  }
  if (loan.status !== "approved") {
    throw new Error("Only approved loans can be marked returned.");
  }
}
