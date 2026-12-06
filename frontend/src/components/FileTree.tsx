import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FileCode2, FileText, FlaskConical, Folder, FolderOpen } from 'lucide-react';
import type { FileNode } from '../types';

interface FileTreeProps {
  nodes: FileNode[];
  selectedPath?: string | null;
  onSelectFile: (path: string) => void;
}

const TreeItem: React.FC<{
  node: FileNode;
  depth: number;
  selectedPath?: string | null;
  onSelectFile: (path: string) => void;
}> = ({ node, depth, selectedPath, onSelectFile }) => {
  const [open, setOpen] = useState(depth < 2);
  const isDir = node.type === 'directory';
  const isSelected = selectedPath === node.path;

  return (
    <div>
      <button
        type="button"
        onClick={() => (isDir ? setOpen((v) => !v) : onSelectFile(node.path))}
        style={{ paddingLeft: `${depth * 14 + 10}px` }}
        className={`w-full flex items-center gap-2 py-1.5 pr-2 text-left text-xs rounded-md transition cursor-pointer ${
          isSelected
            ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
            : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
        }`}
      >
        {isDir ? (
          <>
            {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
            {open ? <FolderOpen className="w-4 h-4 text-blue-400 shrink-0" /> : <Folder className="w-4 h-4 text-blue-400 shrink-0" />}
          </>
        ) : (
          <>
            <span className="w-3.5 shrink-0" />
            {node.is_test ? (
              <FlaskConical className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            ) : node.language === 'Python' || node.language === 'TypeScript' ? (
              <FileCode2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </>
        )}
        <span className="truncate flex-1 font-mono text-[12px]">{node.name}</span>
        {!isDir && node.is_test && (
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
            test
          </span>
        )}
      </button>
      {isDir && open && node.children && (
        <div>
          {node.children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelectFile={onSelectFile}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const FileTree: React.FC<FileTreeProps> = ({ nodes, selectedPath, onSelectFile }) => {
  if (!nodes.length) {
    return <div className="p-4 text-xs text-slate-500">No files discovered yet.</div>;
  }
  return (
    <div className="space-y-0.5 py-1">
      {nodes.map((node) => (
        <TreeItem key={node.path} node={node} depth={0} selectedPath={selectedPath} onSelectFile={onSelectFile} />
      ))}
    </div>
  );
};
