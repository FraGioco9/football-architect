export function parseMatchContextQuery(raw:string):{season:number;competition:string};
export function parsePlayerMatchesQuery(raw?:string):{season:'all'|number;competition:string;cursor:string|null;limit:number};

export function parseMatchDirectoryQuery(raw:string):{season:number;day:number};
