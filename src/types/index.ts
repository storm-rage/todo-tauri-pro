/** 任务状态 */
export type TodoStatus = "not_started" | "in_progress" | "completed";

/** 应用主题 */
export type Theme = "light" | "dark";

/** 任务群组 */
export interface TodoGroup {
  id: number;
  name: string;
  color: string;
}

/** 任务步骤 */
export interface Step {
  id: number;
  text: string;
  completed: boolean;
}

/** 任务 */
export interface Todo {
  id: number;
  title: string;
  status: TodoStatus;
  groupId: number;
  note: string;
  steps: Step[];
  createdAt: string;
}

/** 界面布局持久化数据 */
export interface UiLayout {
  groupColWidth: number;
}

/** 持久化的应用数据 */
export interface AppData {
  groups: TodoGroup[];
  todos: Todo[];
  nextGroupId: number;
  nextTodoId: number;
  nextStepId: number;
  theme: Theme;
}
