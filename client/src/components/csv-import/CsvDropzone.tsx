import { useRef } from 'react';
import { Upload } from 'lucide-react';

interface CsvDropzoneProps {
  accept: string;
  hint: string;
  onFile: (file: File) => void;
}

export function CsvDropzone({ accept, hint, onFile }: CsvDropzoneProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border p-8 transition-colors hover:border-primary/50 hover:bg-primary/5"
        onClick={() => fileRef.current?.click()}
      >
        <Upload className="h-8 w-8 text-muted-foreground" />
        <span className="text-sm font-medium text-foreground">Choisir un fichier</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </>
  );
}
