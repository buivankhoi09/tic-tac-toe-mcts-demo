import { useMemo } from "react";
import type { NodeView, SearchSnapshot } from "../types/mcts";
import { formatShortCoord } from "../utils/board";
import { formatQ } from "../utils/format";

interface SearchTreeProps {
  search: SearchSnapshot;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

interface TreeBranchProps {
  node: NodeView;
  childrenMap: Map<string, NodeView[]>;
  rootId: string;
  pathSet: Set<string>;
  expandedNodeId: string | null;
  recommendedMove: number | null;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  depth: number;
}

function TreeBranch({
  node,
  childrenMap,
  rootId,
  pathSet,
  expandedNodeId,
  recommendedMove,
  selectedNodeId,
  onSelectNode,
  depth,
}: TreeBranchProps) {
  const children = childrenMap.get(node.id) ?? [];
  const isRoot = node.id === rootId;
  const isSelected = selectedNodeId === node.id;
  const isInPath = pathSet.has(node.id);
  const isExpanded = expandedNodeId === node.id;
  const isRecommendedChild =
    node.parentId === rootId &&
    node.move !== null &&
    recommendedMove === node.move;

  return (
    <li className="tree-item">
      <button
        type="button"
        data-testid={`tree-node-${node.id}`}
        aria-pressed={isSelected}
        onClick={() => onSelectNode(node.id)}
        className={[
          "tree-node-btn",
          isSelected ? "tree-node-selected" : "",
          isInPath ? "tree-node-in-path" : "",
          isExpanded ? "tree-node-expanded" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="tree-node-main">
          <strong>
            {isRoot
              ? `Gốc (${node.id})`
              : `Ô ${node.move} (${formatShortCoord(node.move ?? 0)})`}
          </strong>
          {!isRoot && <span className="tree-node-id">{node.id}</span>}
        </span>
        <span className="tree-node-stats">
          <span>N = {node.visits}</span>
          <span>Q = {formatQ(node.q)}</span>
        </span>
        <span className="tree-node-badges">
          {isExpanded && <span className="mini-tag tag-expanded">Vừa mở</span>}
          {isInPath && !isExpanded && <span className="mini-tag tag-path">Đường đi</span>}
          {isRecommendedChild && (
            <span className="mini-tag tag-rec">Đề xuất</span>
          )}
        </span>
      </button>

      {children.length > 0 && depth < 12 && (
        <ul className="tree-children">
          {children.map((child) => (
            <TreeBranch
              key={child.id}
              node={child}
              childrenMap={childrenMap}
              rootId={rootId}
              pathSet={pathSet}
              expandedNodeId={expandedNodeId}
              recommendedMove={recommendedMove}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function SearchTree({
  search,
  selectedNodeId,
  onSelectNode,
}: SearchTreeProps) {
  const { rootNode, childrenMap } = useMemo(() => {
    const map = new Map<string, NodeView[]>();
    let root: NodeView | null = null;
    for (const node of search.nodes) {
      if (node.id === search.rootId) {
        root = node;
      }
      if (node.parentId !== null) {
        const list = map.get(node.parentId);
        if (list) {
          list.push(node);
        } else {
          map.set(node.parentId, [node]);
        }
      }
    }
    return { rootNode: root, childrenMap: map };
  }, [search.nodes, search.rootId]);

  const pathSet = useMemo(
    () => new Set(search.trace?.path ?? []),
    [search.trace?.path],
  );

  return (
    <div className="tree-section" data-testid="search-tree">
      <div className="section-header">
        <h4>Cây tìm kiếm (snapshot hiện tại)</h4>
        <span className="section-hint">
          Đang hiển thị {search.nodes.length} nút (gốc, con gốc và đường đi hiện tại)
        </span>
      </div>
      {rootNode ? (
        <div className="tree-scroll">
          <ul className="tree-root">
            <TreeBranch
              node={rootNode}
              childrenMap={childrenMap}
              rootId={search.rootId}
              pathSet={pathSet}
              expandedNodeId={search.trace?.expandedNodeId ?? null}
              recommendedMove={search.recommendedMove}
              selectedNodeId={selectedNodeId}
              onSelectNode={onSelectNode}
              depth={0}
            />
          </ul>
        </div>
      ) : (
        <p className="muted-text">Chưa có dữ liệu cây tìm kiếm.</p>
      )}
    </div>
  );
}
