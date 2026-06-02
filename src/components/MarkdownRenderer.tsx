import ReactMarkdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { openPath } from '@tauri-apps/plugin-opener';
import { convertFileSrc } from '@tauri-apps/api/core';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import 'katex/dist/katex.min.css';

interface MarkdownRendererProps {
  content: string;
  onClick?: () => void;
}

// Expose scroll container ref for parent component
export interface MarkdownRendererRef {
  getScrollElement: () => HTMLDivElement | null;
  setScrollTop: (scrollTop: number) => void;
}

// Process abbreviations: *[ABBR]: Definition
// Extract abbreviation definitions and replace occurrences with <abbr> tags
// Process subscript and superscript: H~2~O, X^2^
function processSubSuper(text: string): string {
  // Protect code blocks from being processed
  const codeBlockRegex = /```[\s\S]*?```|`[^`]+`/g;
  const placeholders: string[] = [];

  // Temporarily replace code blocks with placeholders
  let result = text.replace(codeBlockRegex, (codeBlock) => {
    placeholders.push(codeBlock);
    return `__CODE_BLOCK_${placeholders.length - 1}__`;
  });

  // Process subscript: ~text~ → <sub>text</sub>
  // Must not be followed by space or same marker (to avoid strikethrough ~~)
  result = result.replace(/~([^~\s]+)~/g, '<sub>$1</sub>');

  // Process superscript: ^text^ → <sup>text</sup>
  // Must not be followed by space or same marker
  result = result.replace(/\^([^\^\s]+)\^/g, '<sup>$1</sup>');

  // Restore code blocks
  placeholders.forEach((codeBlock, index) => {
    result = result.replace(`__CODE_BLOCK_${index}__`, codeBlock);
  });

  return result;
}

function processAbbreviations(text: string): string {
  const abbrMap: Record<string, string> = {};

  // Step 1: Extract all abbreviation definitions
  // Pattern: *[ABBR]: Definition
  const abbrDefRegex = /^\*\[([^\]]+)\]:\s*(.+)$/gm;
  let match;

  while ((match = abbrDefRegex.exec(text)) !== null) {
    const abbr = match[1];
    const definition = match[2].trim();
    abbrMap[abbr] = definition;
  }

  // If no abbreviations found, return original text
  if (Object.keys(abbrMap).length === 0) {
    return text;
  }

  // Step 2: Remove abbreviation definition lines from text
  let result = text.replace(abbrDefRegex, '').replace(/\n{3,}/g, '\n\n');

  // Step 3: Replace abbreviation occurrences in text (not in code blocks)
  // We need to be careful not to replace inside code blocks or inline code
  const codeBlockRegex = /```[\s\S]*?```|`[^`]+`/g;
  const placeholders: string[] = [];

  // Temporarily replace code blocks with placeholders
  result = result.replace(codeBlockRegex, (codeBlock) => {
    placeholders.push(codeBlock);
    return `__CODE_BLOCK_${placeholders.length - 1}__`;
  });

  // Replace abbreviations
  for (const [abbr, definition] of Object.entries(abbrMap)) {
    // Match word boundaries to avoid partial matches
    const abbrRegex = new RegExp(`\\b${abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
    result = result.replace(abbrRegex, `<abbr title="${definition}">${abbr}</abbr>`);
  }

  // Restore code blocks
  placeholders.forEach((codeBlock, index) => {
    result = result.replace(`__CODE_BLOCK_${index}__`, codeBlock);
  });

  return result;
}

// Process highlight syntax =={color}text== before passing to markdown
function processHighlights(text: string): string {
  // Replace =={color}text== with <mark class="highlight-{color}">text</mark>
  // Also supports legacy ==text== (no color) as default yellow highlight
  return text.replace(/==(?:\{(\w+)\})?([^=]+)==/g, (_match, color, content) => {
    const highlightClass = color ? `highlight-${color}` : '';
    return `<mark class="${highlightClass}">${content}</mark>`;
  });
}

// Process Windows file paths to prevent Markdown escape issues
// In Markdown, backslash is an escape character, so F:\123\1.jpg becomes F:1231.jpg
// We need to preserve Windows paths by converting them to use forward slashes
// Also need to URL encode non-ASCII characters (like Chinese) for react-markdown to parse correctly
function processFilePaths(text: string): string {
  // Match Markdown image syntax: ![alt](path)
  // Handle Windows paths like ![image](F:\path\file.png)
  let result = text.replace(
    /!\[([^\]]*)\]\(([a-zA-Z]:[\\/][^)]*)\)/g,
    (_match, altText, path) => {
      // Convert backslashes to forward slashes for proper Markdown parsing
      let normalizedPath = path.replace(/\\/g, '/');
      // URL encode the path to handle Chinese characters and other special chars
      // Split by '/' to preserve path separators, encode each segment, then rejoin
      const encodedPath = normalizedPath
        .split('/')
        .map((segment: string) => encodeURIComponent(segment))
        .join('/');
      return `![${altText}](${encodedPath})`;
    }
  );

  // Match Markdown link syntax: [text](path)
  // Handle Windows paths like [text](F:\path\file.txt)
  result = result.replace(
    /\[([^\]]*)\]\(([a-zA-Z]:[\\/][^)]*)\)/g,
    (_match, linkText, path) => {
      // Convert backslashes to forward slashes for proper Markdown parsing
      const normalizedPath = path.replace(/\\/g, '/');
      return `[${linkText}](${normalizedPath})`;
    }
  );

  return result;
}

export const MarkdownRenderer = forwardRef<MarkdownRendererRef, MarkdownRendererProps>(
  function MarkdownRenderer({ content }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);

    // Expose scroll container ref for parent component
    useImperativeHandle(ref, () => ({
      getScrollElement: () => containerRef.current,
      setScrollTop: (scrollTop: number) => {
        if (containerRef.current) {
          containerRef.current.scrollTop = scrollTop;
        }
      },
    }), []);
  // Process: file paths → sub/sup → abbreviations → highlights
  const pathProcessed = processFilePaths(content);
  const subSuperProcessed = processSubSuper(pathProcessed);
  const abbrProcessed = processAbbreviations(subSuperProcessed);
  const processedContent = processHighlights(abbrProcessed);

  return (
    <div ref={containerRef} className="markdown-preview">
      {content ? (
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeRaw, rehypeKatex]}
          components={{
            h1: ({ children, node: _node }) => <h1 className="md-h1">{children}</h1>,
            h2: ({ children, node: _node }) => <h2 className="md-h2">{children}</h2>,
            h3: ({ children, node: _node }) => <h3 className="md-h3">{children}</h3>,
            p: ({ children, node: _node }) => {
              // Check if children contains highlight markers
              return <p className="md-p">{children}</p>;
            },
            ul: ({ children, node: _node }) => <ul className="md-ul">{children}</ul>,
            ol: ({ children, node: _node }) => <ol className="md-ol">{children}</ol>,
            li: ({ children, node: _node }) => <li className="md-li">{children}</li>,
            code: ({ className, children, node: _node, ...props }) => {
              const match = /language-(\w+)/.exec(className || '');
              const language = match ? match[1] : '';
              const isInline = !match;

              if (isInline) {
                return <code className="md-code-inline" {...props}>{children}</code>;
              }

              return (
                <SyntaxHighlighter
                  style={oneLight}
                  language={language}
                  PreTag="div"
                  customStyle={{
                    margin: '0.5em 0',
                    borderRadius: '6px',
                    fontSize: '14px',
                    background: 'rgba(0, 0, 0, 0.04)',
                    padding: '0.8em 1em',
                  }}
                  codeTagProps={{
                    style: {
                      fontFamily: "'Cascadia Code', 'Fira Code', 'Consolas', monospace",
                    }
                  }}
                >
                  {String(children).replace(/\n$/, '')}
                </SyntaxHighlighter>
              );
            },
            pre: ({ children, node: _node }) => <div className="md-pre">{children}</div>,
            blockquote: ({ children, node: _node }) => <blockquote className="md-blockquote">{children}</blockquote>,
            a: ({ href, children, node: _node, ...props }) => {
              // Normalize href to handle relative paths
              let normalizedHref = href;
              let localPath: string | null = null;

              if (href) {
                // Check if it already has a protocol
                const hasProtocol = href.match(/^(https?:|ftp:|file:|mailto:|tel:)/i);

                if (!hasProtocol) {
                  // Check if it looks like a URL (www. or contains .)
                  if (href.match(/^www\./i) || href.match(/^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}/i)) {
                    normalizedHref = `https://${href}`;
                  }
                  // Check if it looks like a Windows file path (C:\, D:\, etc.)
                  else if (href.match(/^[a-zA-Z]:[\\\/]/)) {
                    localPath = href; // Store original path for Tauri opener
                    normalizedHref = '#'; // Use # to prevent navigation
                  }
                  // Check if it looks like a Unix file path
                  else if (href.match(/^\/[^/]/)) {
                    localPath = href;
                    normalizedHref = '#';
                  }
                } else if (href.match(/^file:\/\//i)) {
                  // Extract path from file:// URL
                  // file:///C:/path -> C:/path
                  // file:///path -> /path
                  localPath = href.replace(/^file:\/\//i, '').replace(/^\/([a-zA-Z]:)/i, '$1');
                  normalizedHref = '#';
                }
              }

              const handleClick = async (e: React.MouseEvent) => {
                if (localPath) {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    // Use Tauri opener to open local files
                    await openPath(localPath);
                  } catch (error) {
                    console.error('Failed to open local file:', error);
                  }
                }
              };

              return (
                <a
                  href={normalizedHref}
                  className="md-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleClick}
                  {...props}
                >
                  {children}
                </a>
              );
            },
            strong: ({ children, node: _node }) => <strong className="md-strong">{children}</strong>,
            em: ({ children, node: _node }) => <em className="md-em">{children}</em>,
            img: ({ src, alt, node: _node, ...props }) => {
              if (!src) return null;

              let imageSrc = src;

              // Check if it's a local file path
              // Could be: D:/path, D:\path, D%3A/path (URL encoded), file://, or /unix/path
              const isLocalPath = src.match(/^[a-zA-Z]:[\\\/]/) ||
                                  src.match(/^[a-zA-Z]%3A/i) ||
                                  src.match(/^file:\/\//i) ||
                                  src.startsWith('/');

              if (isLocalPath) {
                // Decode URL-encoded path first (handles Chinese characters etc.)
                let localPath = decodeURIComponent(src);

                // Normalize the path - ensure forward slashes
                localPath = localPath.replace(/\\/g, '/');

                // Remove file:// prefix if present
                if (localPath.match(/^file:\/\//i)) {
                  localPath = localPath.replace(/^file:\/\//i, '').replace(/^\/([a-zA-Z]:)/i, '$1');
                }

                // Convert local path to Tauri asset URL
                try {
                  imageSrc = convertFileSrc(localPath);
                } catch (error) {
                  console.error('Failed to convert file path:', error);
                }
              }

              return (
                <img
                  src={imageSrc}
                  alt={alt || ''}
                  className="md-image"
                  loading="lazy"
                  {...props}
                />
              );
            },
            // GFM 表格支持
            table: ({ children, node: _node }) => <table className="md-table">{children}</table>,
            thead: ({ children, node: _node }) => <thead className="md-thead">{children}</thead>,
            tbody: ({ children, node: _node }) => <tbody className="md-tbody">{children}</tbody>,
            tr: ({ children, node: _node }) => <tr className="md-tr">{children}</tr>,
            th: ({ children, node: _node }) => <th className="md-th">{children}</th>,
            td: ({ children, node: _node }) => <td className="md-td">{children}</td>,
          }}
        >
          {processedContent}
        </ReactMarkdown>
      ) : (
        <p className="placeholder">Click to start writing... ✏️</p>
      )}
    </div>
  );
});
