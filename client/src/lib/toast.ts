import { toast } from 'sonner';

export const notify = {
  success: (message: string, description?: string) => toast.success(message, { description }),

  // One toast for a failure that repeats, such as an autosave while offline.
  error: (message: string, description?: string) =>
    toast.error(message, { id: message, description }),

  info: (message: string, description?: string) => toast.info(message, { description }),
};
