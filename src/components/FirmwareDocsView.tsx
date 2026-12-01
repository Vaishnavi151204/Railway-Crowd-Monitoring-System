import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText } from 'lucide-react';
import type { ProjectFileItem } from '../types';

export const FirmwareDocsView: React.FC = () => {
  const [files, setFiles] = useState<ProjectFileItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('ino');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const loadFiles = async () => {
      try {
        const res = await fetch('/api/project-files');
        if (!res.ok) throw new Error('Unable to load project deliverables.');
        const data = (await res.json()) as { files: ProjectFileItem[] };
        if (active) {
          setFiles(data.files);
          if (data.files.length > 0) {
            setSelectedId(data.files[0].id);
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load files.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadFiles();
    return () => {
      active = false;
    };
  }, []);

  const selectedFile = files.find((f) => f.id === selectedId) || files[0] || null;
  const firmwareFiles = files.filter((f) => f.category === 'firmware');
  const docFiles = files.filter((f) => f.category === 'documentation');

  const handleCopy = async () => {
    if (!selectedFile) return;
    await navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!selectedFile) return;
    const filename = selectedFile.path.split('/').pop() || 'file.txt';
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          ESP32 Firmware &amp; Project Documentation
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Inspect, copy, or download the Arduino IDE C/C++ firmware modules and engineering
          documentation directly from the repository.
        </p>
      </div>

      {loading && (
        <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-4 text-sm">
          {error}
        </div>
      )}

      {!loading && !error && selectedFile && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* File Browser Sidebar */}
          <aside className="bg-white border border-slate-200 rounded-lg p-4 space-y-5">
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-2">
                ESP32 Firmware (Arduino IDE)
              </div>
              <div className="space-y-1">
                {firmwareFiles.map((file) => {
                  const name = file.path.split('/').pop() || file.path;
                  const active = file.id === selectedFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedId(file.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-md text-xs font-mono flex items-center gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <div className="text-xs font-semibold text-slate-500 mb-2">
                Engineering Documentation
              </div>
              <div className="space-y-1">
                {docFiles.map((file) => {
                  const name = file.path.split('/').pop() || file.path;
                  const active = file.id === selectedFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedId(file.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-md text-xs font-mono flex items-center gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Code / Document Viewer */}
          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold text-slate-900 truncate">
                  {selectedFile.path}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{selectedFile.description}</div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            </div>

            <pre className="p-5 text-xs font-mono leading-relaxed bg-slate-950 text-slate-100 overflow-x-auto max-h-[680px]">
              <code>{selectedFile.content}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
