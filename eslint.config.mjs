import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";

export default tseslint.config(
	{ ignores: ["node_modules/**", "main.js", ".test-build/**", "tests/**", "*.mjs"] },
	...obsidianmd.configs.recommended,
	{
		files: ["src/**/*.ts"],
		languageOptions: { parser: tseslint.parser, parserOptions: { project: "./tsconfig.json" } },
		rules: { "obsidianmd/no-unsupported-api": ["error", { minAppVersion: "1.5.7" }] },
	},
);
