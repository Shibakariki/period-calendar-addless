export type Cycle = {
  id: number;
  startDate: string;       // 'YYYY-MM-DD'
  endDate: string | null;
  predictedCycleTime: number;
  isPredicted: boolean;
  notes: string | null;
  flow: number | null;     // 1–5, null = not set
  painTypes: string[] | null;
};

export type NewCycle = Omit<Cycle, 'id'>;