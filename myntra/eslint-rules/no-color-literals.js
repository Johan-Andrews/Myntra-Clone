const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FUNC_COLOR_RE = /^(?:rgb|rgba|hsl|hsla)\s*\(/i;
const NAMED_COLORS = new Set([
  "white",
  "black",
  "red",
  "blue",
  "green",
  "yellow",
  "gray",
  "grey",
  "pink",
  "purple",
  "orange",
  "brown",
  "cyan",
  "magenta",
  "silver",
  "gold",
]);

const COLOR_PROP_NAMES = new Set([
  "color",
  "backgroundColor",
  "borderColor",
  "borderTopColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderRightColor",
  "shadowColor",
  "tintColor",
  "placeholderTextColor",
  "selectionColor",
  "tabBarActiveTintColor",
  "tabBarInactiveTintColor",
  "headerTintColor",
  "fill",
  "stroke",
  "lightColor",
  "darkColor",
]);

function isColorLiteral(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed)) return true;
  if (FUNC_COLOR_RE.test(trimmed)) return true;
  return NAMED_COLORS.has(trimmed.toLowerCase());
}

function getPropName(node) {
  if (!node) return "";
  if (node.type === "Identifier") return node.name;
  if (node.type === "JSXIdentifier") return node.name;
  if (node.type === "Literal") return String(node.value);
  return "";
}

module.exports = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow hardcoded color literals outside theme/",
    },
    schema: [],
  },
  create(context) {
    const filename = (context.getFilename ? context.getFilename() : context.filename || "").replace(/\\/g, "/");
    if (
      filename.includes("/theme/") ||
      filename.includes("/__tests__/") ||
      filename.includes("/eslint-rules/")
    ) {
      return {};
    }

    function reportIfColor(node, value, requireColorContext = false) {
      if (!isColorLiteral(value)) return;
      if (requireColorContext && typeof value === "string") {
        // Hex and rgb()/hsl() literals are always flagged anywhere; named words only in color props.
        const trimmed = value.trim();
        if (!HEX_COLOR_RE.test(trimmed) && !FUNC_COLOR_RE.test(trimmed)) {
          return;
        }
      }
      context.report({
        node,
        message: `Avoid hardcoded color literal "${value}" outside theme/. Use palette tokens from useTheme().`,
      });
    }

    return {
      Literal(node) {
        if (typeof node.value !== "string") return;
        const parent = node.parent;
        if (parent && parent.type === "Property" && parent.value === node) {
          const propName = getPropName(parent.key);
          if (COLOR_PROP_NAMES.has(propName)) {
            reportIfColor(node, node.value, false);
            return;
          }
        }
        if (parent && parent.type === "JSXAttribute" && parent.value === node) {
          const propName = getPropName(parent.name);
          if (COLOR_PROP_NAMES.has(propName)) {
            reportIfColor(node, node.value, false);
            return;
          }
        }
        if (
          parent &&
          parent.type === "JSXExpressionContainer" &&
          parent.parent &&
          parent.parent.type === "JSXAttribute"
        ) {
          const propName = getPropName(parent.parent.name);
          if (COLOR_PROP_NAMES.has(propName)) {
            reportIfColor(node, node.value, false);
            return;
          }
        }
        reportIfColor(node, node.value, true);
      },
      TemplateLiteral(node) {
        if (node.expressions.length === 0 && node.quasis.length === 1) {
          reportIfColor(node, node.quasis[0].value.cooked, true);
        }
      },
    };
  },
};
