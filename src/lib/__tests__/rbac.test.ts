import { describe, expect, it } from "vitest";
import {
  assertAdmin,
  assertAuthenticated,
  assertCanDeleteTool,
  assertCanMarkLoanReturned,
  assertCanMutateTool,
  assertCanRequestBorrow,
  assertCanRespondToLoan,
  validateBorrowDateRange,
  type AuthUserLike,
} from "../../../convex/lib/rbac";

const owner: AuthUserLike = { _id: "user_owner", role: "user" };
const borrower: AuthUserLike = { _id: "user_borrower", role: "user" };
const stranger: AuthUserLike = { _id: "user_stranger", role: "user" };
const admin: AuthUserLike = { _id: "user_admin", role: "admin" };

describe("Server-side RBAC guards", () => {
  it("requires authentication and admin role explicitly", () => {
    expect(() => assertAuthenticated(null)).toThrow(/Unauthorized/);
    expect(() => assertAuthenticated(undefined)).toThrow(/Unauthorized/);
    expect(() => assertAuthenticated(owner)).not.toThrow();

    expect(() => assertAdmin(owner)).toThrow(/Forbidden/);
    expect(() => assertAdmin(admin)).not.toThrow();
  });

  it("restricts tool edits strictly to the tool owner", () => {
    expect(() => assertCanMutateTool(owner, owner._id)).not.toThrow();
    expect(() => assertCanMutateTool(stranger, owner._id)).toThrow(/Forbidden/);
    expect(() => assertCanMutateTool(admin, owner._id)).toThrow(/Forbidden/);
  });

  it("allows tool deletion only by owner or admin", () => {
    expect(() => assertCanDeleteTool(owner, owner._id)).not.toThrow();
    expect(() => assertCanDeleteTool(admin, owner._id)).not.toThrow();
    expect(() => assertCanDeleteTool(stranger, owner._id)).toThrow(/Forbidden/);
  });

  it("prevents borrowing own tool or unavailable tools", () => {
    expect(() =>
      assertCanRequestBorrow(borrower, {
        ownerId: owner._id,
        status: "available",
      }),
    ).not.toThrow();

    expect(() =>
      assertCanRequestBorrow(owner, {
        ownerId: owner._id,
        status: "available",
      }),
    ).toThrow(/own tool/i);

    expect(() =>
      assertCanRequestBorrow(borrower, {
        ownerId: owner._id,
        status: "on_loan",
      }),
    ).toThrow(/not currently available/i);

    expect(() =>
      assertCanRequestBorrow(borrower, {
        ownerId: owner._id,
        status: "archived",
      }),
    ).toThrow(/not currently available/i);
  });

  it("validates borrow date ranges and rejects invalid calendar dates", () => {
    expect(() =>
      validateBorrowDateRange("2026-05-01", "2026-05-01"),
    ).not.toThrow();
    expect(() =>
      validateBorrowDateRange("2026-05-01", "2026-05-05"),
    ).not.toThrow();

    expect(() =>
      validateBorrowDateRange("2026-05-05", "2026-05-01"),
    ).toThrow(/on or after/i);
    expect(() =>
      validateBorrowDateRange("2026-02-30", "2026-03-02"),
    ).toThrow(/valid calendar date/i);
    expect(() =>
      validateBorrowDateRange("05/01/2026", "2026-05-02"),
    ).toThrow(/YYYY-MM-DD/);
  });

  it("restricts loan approval/decline strictly to owner on pending loans", () => {
    expect(() =>
      assertCanRespondToLoan(owner, { ownerId: owner._id, status: "pending" }),
    ).not.toThrow();

    expect(() =>
      assertCanRespondToLoan(borrower, {
        ownerId: owner._id,
        status: "pending",
      }),
    ).toThrow(/Forbidden/);

    expect(() =>
      assertCanRespondToLoan(admin, { ownerId: owner._id, status: "pending" }),
    ).toThrow(/Forbidden/);

    expect(() =>
      assertCanRespondToLoan(owner, { ownerId: owner._id, status: "approved" }),
    ).toThrow(/Only pending/i);
  });

  it("allows marking approved loans returned only by owner or admin", () => {
    expect(() =>
      assertCanMarkLoanReturned(owner, {
        ownerId: owner._id,
        status: "approved",
      }),
    ).not.toThrow();

    expect(() =>
      assertCanMarkLoanReturned(admin, {
        ownerId: owner._id,
        status: "approved",
      }),
    ).not.toThrow();

    expect(() =>
      assertCanMarkLoanReturned(borrower, {
        ownerId: owner._id,
        status: "approved",
      }),
    ).toThrow(/Forbidden/);

    expect(() =>
      assertCanMarkLoanReturned(stranger, {
        ownerId: owner._id,
        status: "approved",
      }),
    ).toThrow(/Forbidden/);

    expect(() =>
      assertCanMarkLoanReturned(owner, {
        ownerId: owner._id,
        status: "pending",
      }),
    ).toThrow(/Only approved/i);
  });
});
