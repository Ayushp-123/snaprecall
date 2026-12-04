import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  StickyNote,
  Upload,
  X,
} from 'lucide-react';
import { ingestDocument } from '../api';
import { formatBytes } from '../utils/format';

const ACCEPTED_EXTENSIONS = '.png,.jpg,.jpeg,.webp,.pdf,.txt,.md';

function detectKind(file) {
  const name = (file?.name || '').toLowerCase();
  if (/\.(png|jpe?g|webp)$/.test(name)) return 'image';
  if (/\.pdf$/.test(name)) return 'pdf';
  return 'note';
}

export default function IngestPanel({ onIngested, onCloseModal, isModal = false }) {
  const fileInputId = useId();
  const noteInputId = useId();
  const inputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [note, setNote] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successRecord, setSuccessRecord] = useState(null);

  useEffect(() => {
    if (!selectedFile || detectKind(selectedFile) !== 'image') {
      setPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  function handleSelectFile(file) {
    if (!file) return;
    setSelectedFile(file);
    setErrorMessage('');
    setSuccessRecord(null);
  }

  function handleFileInputChange(event) {
    const file = event.target.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    setPreviewUrl('');
    setErrorMessage('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }

  function handleDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      handleSelectFile(file);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedFile || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage('');
    setSuccessRecord(null);

    try {
      const created = await ingestDocument(selectedFile, note);
      setSuccessRecord(created);
      setSelectedFile(null);
      setPreviewUrl('');
      setNote('');
      if (inputRef.current) {
        inputRef.current.value = '';
      }
      onIngested?.(created);
      if (isModal && onCloseModal) {
        onCloseModal();
      }
    } catch (err) {
      setErrorMessage(
        err?.message || 'Unable to ingest this file. Check file format and content.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const fileKind = selectedFile ? detectKind(selectedFile) : null;

  return (
    <section
      aria-label="Capture and index document"
      className={`border border-[#DFD9CD] bg-[#FFFFFF] ${isModal ? 'p-5' : 'p-4'}`}
    >
      <div className="mb-3 flex items-center justify-between border-b border-[#EFECE4] pb-2.5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#878176]">
            01 / Capture to Vault
          </p>
          <h2 className="font-serif text-lg font-medium text-[#181715]">
            Index Screenshot, PDF, or Note
          </h2>
        </div>
        {isModal && onCloseModal && (
          <button
            type="button"
            onClick={onCloseModal}
            aria-label="Close capture dialog"
            className="flex h-7 w-7 items-center justify-center border border-[#DFD9CD] text-[#57534B] hover:border-[#181715] hover:text-[#181715]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Dropzone / Selected File Preview */}
        {!selectedFile ? (
          <label
            htmlFor={fileInputId}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center border border-dashed px-4 py-6 text-center transition-colors ${
              isDragging
                ? 'border-[#B84323] bg-[#FBF1EE]'
                : 'border-[#C7BFB0] bg-[#FAF9F5] hover:border-[#181715] hover:bg-[#EFECE4]/50'
            }`}
          >
            <Upload
              className={`mb-2 h-5 w-5 ${
                isDragging ? 'text-[#B84323]' : 'text-[#57534B]'
              }`}
              aria-hidden="true"
            />
            <span className="text-sm font-medium text-[#181715]">
              Drop a file here, or <span className="text-[#B84323] underline underline-offset-2">browse</span>
            </span>
            <span className="mt-1 font-mono text-[11px] text-[#878176]">
              PNG · JPG · WEBP · PDF · TXT · MD
            </span>
            <input
              ref={inputRef}
              id={fileInputId}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              onChange={handleFileInputChange}
              className="sr-only"
            />
          </label>
        ) : (
          <div className="border border-[#CFC8B9] bg-[#FAF9F5] p-3">
            <div className="flex items-start gap-3">
              {fileKind === 'image' && previewUrl ? (
                <img
                  src={previewUrl}
                  alt={selectedFile.name}
                  className="h-14 w-14 shrink-0 border border-[#DFD9CD] bg-[#EFECE4] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-[#DFD9CD] bg-[#EFECE4] text-[#57534B]">
                  {fileKind === 'pdf' ? (
                    <FileText className="h-5 w-5" />
                  ) : fileKind === 'image' ? (
                    <ImageIcon className="h-5 w-5" />
                  ) : (
                    <StickyNote className="h-5 w-5" />
                  )}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-medium text-[#181715]"
                  title={selectedFile.name}
                >
                  {selectedFile.name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#878176]">
                  {formatBytes(selectedFile.size)} · ready for local extraction
                </p>
              </div>

              <button
                type="button"
                onClick={clearSelectedFile}
                disabled={isSubmitting}
                aria-label="Remove selected file"
                className="flex h-6 w-6 shrink-0 items-center justify-center text-[#57534B] hover:text-[#B84323] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Context Note */}
        <div>
          <label
            htmlFor={noteInputId}
            className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#57534B]"
          >
            <span>Context note (optional)</span>
            <span className="font-mono text-[10px] text-[#878176]">
              improves recall
            </span>
          </label>
          <textarea
            id={noteInputId}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={isSubmitting}
            placeholder="Why did you save this? Add project context, keywords, or summary..."
            className="w-full resize-y border border-[#CFC8B9] bg-[#FFFFFF] px-3 py-2 text-sm text-[#181715] placeholder:text-[#878176] focus:border-[#B84323] focus:outline-none disabled:bg-[#EFECE4]"
          />
        </div>

        {/* Inline Error Feedback */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 border border-[#E5A999] bg-[#FBF1EE] px-3 py-2.5 text-xs leading-relaxed text-[#8F2D13]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success Feedback */}
        {successRecord && !errorMessage && (
          <div
            role="status"
            className="flex items-start gap-2 border border-[#BBD6C7] bg-[#EFF7F2] px-3 py-2 text-xs leading-relaxed text-[#1F563E]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 truncate">
              Indexed <strong className="font-medium">{successRecord.filename}</strong>
            </span>
          </div>
        )}

        {/* Submit Action */}
        <button
          type="submit"
          disabled={!selectedFile || isSubmitting}
          className="flex h-10 w-full items-center justify-center gap-2 border border-[#B84323] bg-[#B84323] px-4 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:border-[#9D361A] hover:bg-[#9D361A] disabled:cursor-not-allowed disabled:border-[#DFD9CD] disabled:bg-[#EFECE4] disabled:text-[#878176]"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Extracting & embedding locally...
            </>
          ) : (
            'Index to Vault'
          )}
        </button>
      </form>
    </section>
  );
}
