interface ProjectContext {
    ccConfigPath: string | null;
    ccConfigFormat: "yml" | "yaml" | "json" | "cjs" | null;
    ccSource: string | null;
    buildDir: string | null;
    packageManager: "npm" | "yarn" | "pnpm" | "bun";
    hasPackageJson: boolean;
    roseyInstalled: boolean;
    rccInstalled: boolean;
    postbuildContent: string | null;
    bookshopDetected: boolean;
    /** Framework that bundles layout `<script>` tags, so a bare specifier resolves. */
    bundledFramework: string | null;
}
declare function detectProject(cwd?: string): ProjectContext;

interface WizardAnswers {
    locales: string[];
    defaultLanguage: string;
    useBuiltinWriteLocales: boolean;
    contentAtRoot: boolean;
    buildDir: string;
    roseyDir: string;
    localesDir: string;
    baseFile: string;
    ccSource: string | null;
    bundledFramework: string | null;
}

/** The `package.json` scripts that run Rosey, in the order `rosey` chains them. */
declare function buildRoseyScripts(answers: WizardAnswers, packageManager: ProjectContext["packageManager"]): Record<string, string>;

/** Remove the top-level `source` and prepend it to every path that was relative to it. */
declare function removeSourceFromYaml(raw: string, source: string): string;
/** Add a `locales_<code>` entry to `data_config` for each locale without one. */
declare function addLocalesToYaml(raw: string, locales: string[], localesDir: string): string;

declare const CLIENT_FILENAME = "client.mjs";
interface InstallClientOptions {
    /** The package's dist/index.mjs. Resolved by the caller, not here. */
    clientPath: string;
    /** Build output dir. The bundle lands at {dest}/_rcc/client.mjs. */
    dest: string;
}
/**
 * Copy the browser client into the finished build output, so non-bundled SSGs
 * can load it from a URL — a browser can't resolve a bare specifier, and Hugo
 * and Jekyll can't reach node_modules from their own build config.
 */
declare function installClient(options: InstallClientOptions): Promise<string>;

/** The CLI's counterpart to normalizeSource in stale.ts, for use without a DOM. */
declare function normalizeSourceNode(s: string): string;

/**
 * Rosey config values, camelCased from Rosey's snake_case keys. Note the
 * terminology mismatch with RCC: Rosey `source` = RCC build dir, Rosey
 * `languages` = RCC locales, Rosey `locales` = the locale-files directory.
 */
interface RoseyConfig {
    /** SSG build output directory (RCC build dir). */
    source?: string;
    /** Translated-site output directory. */
    dest?: string;
    tag?: string;
    separator?: string;
    defaultLanguage?: string;
    /** Locale codes (RCC "locales"). */
    languages?: string[];
    /** Locale-files directory (Rosey `locales`). */
    localesDir?: string;
    /** Path to base.json (Rosey `base`). */
    baseFile?: string;
}
interface RoseyPaths {
    /** Parent of the locales directory. Task files go in its `.rcc/`. */
    roseyDir: string;
    localesDir: string;
    baseFile: string;
}
/**
 * An explicit `--rosey-dir` holds both base.json and locales/. Otherwise each path
 * comes from its own config value, with Rosey's defaults.
 */
declare function resolveRoseyPaths(roseyDir: string | undefined, config: RoseyConfig): RoseyPaths;
/**
 * Resolve config from file then env (env wins), matching Rosey's precedence.
 * CLI flags sit above this, applied by each caller (`flag ?? resolved.value`).
 */
declare function resolveRoseyConfig(cwd?: string, env?: NodeJS.ProcessEnv): RoseyConfig;

/**
 * Resolve an element's full Rosey key by walking up from the element itself,
 * collecting `data-rosey-ns` segments until a `data-rosey-root` boundary, and
 * joining them with its `data-rosey` value (`root:ns:ns:localKey`).
 *
 * Mirrors Rosey's generator: an empty namespace is a segment, an empty root
 * isn't.
 */
declare function resolveRoseyKey(el: Element): string | null;

/**
 * Compare key for two HTML strings: flattens whitespace between tags, `<br/>` vs
 * `<br>`, and whitespace runs. Folding `<br>` to a space means a break-only
 * change doesn't flag; word changes still do. List tightness needs a DOM, so
 * stale.ts layers that on.
 */
declare function collapseSerializerNoise(s: string): string;
/**
 * Space out block tags so a block boundary survives as a word boundary once the
 * tags are gone: `</p>\n<p>` and `</p><p>` must both read as "files. Visual".
 * Inline tags are left alone — padding them would split `un<em>real</em>`.
 */
declare function padBlockBoundaries(html: string): string;

/** A single entry in a Rosey locale file. */
interface LocaleEntry {
    original: string;
    value: string;
    /** Source text as of the last build; powers stale detection. RCC-only field. */
    _base_original?: string;
    /** `value` comes from a content field, rewritten on every build. RCC-only field. */
    _from_field?: true;
    /** Deliberately the same as `original`, so it counts as translated. RCC-only field. */
    _kept_original?: true;
}
/**
 * A locale entry as read back from the CC data API: any field may be absent
 * (partial writes, newly-created entries) and the whole entry may be null.
 */
type LocaleEntryData = Partial<LocaleEntry>;
interface CCFile {
    data: {
        get(opts?: {
            slug?: string;
        }): Promise<LocaleEntryData | null>;
        set(opts: {
            slug: string;
            value: string | LocaleEntry | LocaleEntryData;
        }): Promise<unknown>;
    };
    addEventListener(event: string, listener: () => void): void;
    removeEventListener(event: string, listener: () => void): void;
}
interface CCDataset {
    items(): Promise<CCFile | CCFile[]>;
    addEventListener(event: string, listener: () => void): void;
    removeEventListener(event: string, listener: () => void): void;
}
interface CCApi {
    dataset(key: string): CCDataset;
    createTextEditableRegion(element: HTMLElement, onChange: (content?: string | null) => void, options?: {
        elementType?: string;
        editableType?: string;
        inputConfig?: Record<string, unknown>;
    }): Promise<{
        setContent: (content?: string | null) => void;
    }>;
}
/** Bookshop's live-render runtime. Only present on Bookshop sites. */
interface BookshopLive {
    update(data: unknown, options?: unknown): Promise<boolean>;
}
/** The parts of the v0 `window.CloudCannon` global that RCC calls. */
interface CloudCannonGlobal {
    value(opts?: {
        keepMarkdownAsHTML?: boolean;
        preferBlobs?: boolean;
    }): Promise<unknown>;
    refreshInterface(): void;
}
declare global {
    interface Window {
        CloudCannon?: CloudCannonGlobal;
        CloudCannonAPI?: {
            useVersion(version: string, strict?: boolean): CCApi;
        };
        bookshopLive?: BookshopLive;
        bookshopLiveOptions?: unknown;
        inEditorMode?: boolean;
    }
}

declare function normalizeSource(s: string): string;

interface TranslatedExample {
    key: string;
    original: string;
    value: string;
}
/** `value` is filled in between prepare-translations and merge-translations. */
interface TaskEntry {
    original: string;
    value?: string;
}
interface StaleTaskEntry {
    old_original: string;
    new_original: string;
    old_value: string;
    value?: string;
}
interface TranslationTask {
    _meta: {
        locale: string;
        source_file: string;
        tone_examples: TranslatedExample[];
    };
    untranslated: Record<string, TaskEntry>;
    stale: Record<string, StaleTaskEntry>;
    reused: Record<string, TaskEntry>;
}
interface LocaleOptions {
    roseyDir: string;
    /** Defaults to `{roseyDir}/locales`. */
    localesDir?: string;
    /** Defaults to `{roseyDir}/base.json`. */
    baseFile?: string;
    locale: string;
}
interface PrepareOptions extends LocaleOptions {
    /** Task file path. */
    output?: string;
    /** Number of tone examples. */
    examples?: number;
    /** Rosey's key separator. */
    separator?: string;
    /** Replace a task file that has unmerged translations. */
    force?: boolean;
}
interface PrepareResult {
    localeFile: string;
    /** Null when there is nothing to translate, so no task file is written. */
    taskFile: string | null;
    task: TranslationTask;
    total: number;
    current: number;
    kept: number;
    /** Untranslated entries whose translation belongs in a content field. */
    untranslatedFields: {
        key: string;
        original: string;
        pages: string[];
    }[];
}
interface MergeOptions extends LocaleOptions {
    /** Task file path. */
    input?: string;
    dryRun?: boolean;
}
interface MergeResult {
    localeFile: string;
    taskFile: string;
    merged: TranslatedExample[];
    /** Keys merged with a value the same as the source. */
    kept: string[];
    /** Keys with no `value` in the task file. */
    blank: string[];
    /** Keys that can't be merged, with the reason. */
    skipped: {
        key: string;
        reason: string;
    }[];
    htmlWarnings: (TranslatedExample & {
        issues: string[];
    })[];
}
/** Write a task file holding only the entries that need a translation. */
declare function prepareTranslations(options: PrepareOptions): Promise<PrepareResult>;
/** Merge a filled-in task file into its locale file, then delete the task file. */
declare function mergeTranslations(options: MergeOptions): Promise<MergeResult>;

/** Describe where a translation's tags, links or image sources differ from its source. */
declare function validateHtml(original: string, translated: string): string[];

export { CLIENT_FILENAME, addLocalesToYaml, buildRoseyScripts, collapseSerializerNoise, detectProject, installClient, mergeTranslations, normalizeSource, normalizeSourceNode, padBlockBoundaries, prepareTranslations, removeSourceFromYaml, resolveRoseyConfig, resolveRoseyKey, resolveRoseyPaths, validateHtml };
