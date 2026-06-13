import { createServerFn } from "@tanstack/react-start";

// Server function that routes query executions to the server-only sqlite module.
export const runLocalDbQuery = createServerFn({ method: "POST" })
  .handler(async ({ data }: { data: any }) => {
    // Dynamic import to prevent Node.js libraries from leaking to the client bundle.
    const { executeQuery } = await import("../../lib/db.server");
    return await executeQuery(data);
  });

class QueryBuilder {
  private state: any;

  constructor(table: string) {
    this.state = {
      table,
      action: "select",
      select: "*",
      eq: [] as { column: string; value: any }[],
      order: [] as { column: string; ascending: boolean }[],
      single: false,
      maybeSingle: false,
      data: null as any,
      upsertOptions: null as any,
    };
  }

  select(columns: string = "*") {
    if (this.state.action === "select") {
      this.state.select = columns;
    }
    return this;
  }

  insert(data: any) {
    this.state.action = "insert";
    this.state.data = data;
    return this;
  }

  update(data: any) {
    this.state.action = "update";
    this.state.data = data;
    return this;
  }

  delete() {
    this.state.action = "delete";
    return this;
  }

  upsert(data: any, options?: any) {
    this.state.action = "upsert";
    this.state.data = data;
    this.state.upsertOptions = options;
    return this;
  }

  eq(column: string, value: any) {
    this.state.eq.push({ column, value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.state.order.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  single() {
    this.state.single = true;
    return this;
  }

  maybeSingle() {
    this.state.maybeSingle = true;
    return this;
  }

  then(onfulfilled?: (value: any) => any, onrejected?: (reason: any) => any) {
    return runLocalDbQuery({ data: this.state }).then(onfulfilled, onrejected);
  }
}

export const supabase = {
  from(table: string) {
    return new QueryBuilder(table);
  },
  auth: {
    getSession: async () => ({ data: { session: null } }),
    getClaims: async () => ({ data: {}, error: null })
  }
};
