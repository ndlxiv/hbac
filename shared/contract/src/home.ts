export interface HomeProject {
  publicId: string;
  name: string;
  done: number;
  total: number;
  remaining: number;
}

export interface HomeActivity {
  id: string;
  kind: 'comment' | 'status' | 'announcement' | 'event' | 'document';
  title: string;
  actor: string;
  at: string;
  link: string;
}

export interface HomeActivityPage {
  items: HomeActivity[];
  next: string | null;
}
