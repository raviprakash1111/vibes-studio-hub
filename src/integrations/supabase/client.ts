import { db } from "@/lib/firebase";
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  limit 
} from "firebase/firestore";

async function executeFirebaseQuery(state: any): Promise<{ data: any; error: any }> {
  const { table, action, select, eq = [], order = [], single, maybeSingle, data, upsertOptions } = state;

  try {
    if (action === "select") {
      const collRef = collection(db, table);
      const queryConstraints: any[] = [];
      
      for (const filter of eq) {
        queryConstraints.push(where(filter.column, "==", filter.value));
      }
      
      for (const ord of order) {
        queryConstraints.push(orderBy(ord.column, ord.ascending ? "asc" : "desc"));
      }

      if (single || maybeSingle) {
        queryConstraints.push(limit(1));
      }

      const q = query(collRef, ...queryConstraints);
      const snapshot = await getDocs(q);
      
      let results = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

      // Handle Joins
      let isJoin = false;
      let joinTable = "";
      let joinFields: string[] = [];

      if (table === "bills" && select && select.includes("students")) {
        isJoin = true;
        joinTable = "students";
        const match = select.match(/students\(([^)]+)\)/);
        joinFields = match ? match[1].split(",").map((s: string) => s.trim()) : ["name", "batch", "phone"];
      } else if (table === "students" && select && select.includes("families")) {
        isJoin = true;
        joinTable = "families";
        const match = select.match(/families\(([^)]+)\)/);
        joinFields = match ? match[1].split(",").map((s: string) => s.trim()) : ["name", "discount_type", "discount_value"];
      }

      if (isJoin) {
        for (let row of results) {
          const relationId = joinTable === "students" ? row.student_id : row.family_id;
          if (relationId) {
            const relDoc = await getDoc(doc(db, joinTable, relationId));
            if (relDoc.exists()) {
              const relData = relDoc.data() as any;
              const joinedObj: any = {};
              joinFields.forEach(field => {
                joinedObj[field] = relData[field] !== undefined ? relData[field] : null;
              });
              row[joinTable] = joinedObj;
            } else {
              row[joinTable] = null;
            }
          } else {
            row[joinTable] = null;
          }
        }
      }

      if (single || maybeSingle) {
        if (results.length === 0) {
          if (single) return { data: null, error: { message: "Row not found" } };
          return { data: null, error: null };
        }
        return { data: results[0], error: null };
      }

      return { data: results, error: null };
    }

    else if (action === "insert") {
      const nowStr = new Date().toISOString();
      const insertOne = async (rowObj: any) => {
        const rowData = { ...rowObj };
        if (!rowData.created_at) rowData.created_at = nowStr;
        if (!rowData.updated_at) rowData.updated_at = nowStr;
        
        const newDocRef = doc(collection(db, table));
        const targetId = rowData.id || newDocRef.id;
        
        await setDoc(doc(db, table, targetId), { ...rowData, id: targetId });
        return { ...rowData, id: targetId };
      };

      if (Array.isArray(data)) {
        const results = await Promise.all(data.map(obj => insertOne(obj)));
        return { data: results, error: null };
      } else {
        const result = await insertOne(data);
        return { data: result, error: null };
      }
    }

    else if (action === "update") {
      const collRef = collection(db, table);
      const queryConstraints: any[] = eq.map((filter: any) => where(filter.column, "==", filter.value));
      const q = query(collRef, ...queryConstraints);
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        return { data: null, error: { message: "Update must have valid filters that match a document" } };
      }

      const nowStr = new Date().toISOString();
      const rowData = { ...data, updated_at: nowStr };
      delete rowData.id; 

      const promises = snapshot.docs.map(document => 
        updateDoc(doc(db, table, document.id), rowData)
      );
      await Promise.all(promises);

      return { data: null, error: null };
    }

    else if (action === "delete") {
      const collRef = collection(db, table);
      const queryConstraints: any[] = eq.map((filter: any) => where(filter.column, "==", filter.value));
      const q = query(collRef, ...queryConstraints);
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        return { data: null, error: { message: "Delete must have valid filters that match a document" } };
      }

      const promises = snapshot.docs.map(document => 
        deleteDoc(doc(db, table, document.id))
      );
      await Promise.all(promises);

      return { data: null, error: null };
    }

    else if (action === "upsert") {
      const onConflictKey = upsertOptions?.onConflict || "id";
      const nowStr = new Date().toISOString();

      const upsertOne = async (rowObj: any) => {
        let existingId = rowObj.id;
        const conflictVal = rowObj[onConflictKey];

        if (!existingId && conflictVal) {
          const q = query(collection(db, table), where(onConflictKey, "==", conflictVal));
          const snapshot = await getDocs(q);
          if (!snapshot.empty) {
            existingId = snapshot.docs[0].id;
          }
        }

        if (existingId) {
          const docRef = doc(db, table, existingId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const updateData = { ...rowObj, updated_at: nowStr };
            delete updateData.id;
            await updateDoc(docRef, updateData);
            return { ...docSnap.data(), ...rowObj, id: existingId, updated_at: nowStr };
          }
        }

        const rowData = { ...rowObj };
        if (!rowData.created_at) rowData.created_at = nowStr;
        if (!rowData.updated_at) rowData.updated_at = nowStr;
        
        const newDocRef = doc(collection(db, table));
        const targetId = existingId || rowData.id || newDocRef.id;
        await setDoc(doc(db, table, targetId), { ...rowData, id: targetId });
        return { ...rowData, id: targetId };
      };

      if (Array.isArray(data)) {
        const results = await Promise.all(data.map(obj => upsertOne(obj)));
        return { data: results, error: null };
      } else {
        const result = await upsertOne(data);
        return { data: result, error: null };
      }
    }

    return { data: null, error: { message: `Unknown action: ${action}` } };
  } catch (err: any) {
    console.error("Firebase database error:", err);
    return { data: null, error: { message: err.message || "Firebase database error" } };
  }
}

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
    return executeFirebaseQuery(this.state).then(onfulfilled, onrejected);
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
