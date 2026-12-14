import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { MAX_SOURCE_LIMIT_SUMMARY } from '@/constants/analysis';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';

interface UploadDropzoneProps {
  onFile: (file: File | null) => void;
  fileName?: string | null;
  error?: string | null;
  disabled?: boolean;
}

const DEFAULT_HELPER = `Supports single .gno source files up to ${MAX_SOURCE_LIMIT_SUMMARY}`;

export function UploadDropzone({
  onFile,
  fileName,
  error,
  disabled = false,
}: UploadDropzoneProps) {
  const inputId = useId();
  const helperId = useId();
  const dragDepth = useRef(0);
  const [dragActive, setDragActive] = useState(false);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    onFile(file);
    event.target.value = '';
  };

  const handleDragEnter = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current = Math.max(0, dragDepth.current - 1);

    if (dragDepth.current === 0) {
      setDragActive(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current = 0;
    setDragActive(false);

    if (disabled) {
      return;
    }

    onFile(event.dataTransfer.files?.[0] ?? null);
  };

  return (
    <div className="flex flex-col gap-gutter-sm">
      <label
        htmlFor={inputId}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-gutter-sm rounded-[8px] border border-dashed border-outline bg-surface-container-lowest p-gutter-xl text-center transition-colors duration-state-change hover:border-primary focus-within:border-primary focus-within:ring-1 focus-within:ring-primary',
          dragActive && 'border-primary bg-surface-container',
          disabled && 'pointer-events-none opacity-60',
          error && 'border-error',
        )}
      >
        <Icon
          name="upload_file"
          className="text-headline-lg text-primary"
          filled={Boolean(fileName)}
        />
        <span className="font-title text-title-md text-on-surface">
          Drop a .gno file here or browse
        </span>
        <span
          id={helperId}
          className="font-body text-body-sm text-on-surface-variant"
        >
          {fileName ? `Selected: ${fileName}` : DEFAULT_HELPER}
        </span>
        <input
          id={inputId}
          type="file"
          accept=".gno"
          className="sr-only"
          disabled={disabled}
          aria-label="Upload .gno file"
          aria-describedby={helperId}
          onChange={handleChange}
        />
      </label>
      {error ? (
        <span role="alert" className="font-body text-body-sm text-error">
          {error}
        </span>
      ) : null}
    </div>
  );
}
