interface WriteLocalesOptions {
    roseyDir?: string;
    /** Defaults to `{roseyDir}/locales`. */
    localesDir?: string;
    /** Defaults to `{roseyDir}/base.json`. */
    baseFile?: string;
    locales?: string[];
    /** Build output directory. Writes a locale manifest to {dest}/_rcc/locales.json for runtime locale discovery. */
    dest: string;
    /** When true, keys in the locale file that are not in base.json are preserved instead of deleted. Useful during migration to remap translations before cleanup. */
    keepUnused?: boolean;
    /** Rosey's key separator. Defaults to `:`. */
    separator?: string;
}
declare function writeLocales(options: WriteLocalesOptions): Promise<void>;

export { type WriteLocalesOptions, writeLocales };
