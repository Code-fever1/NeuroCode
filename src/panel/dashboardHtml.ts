export function dashboardHtml(options: {
  cspSource: string;
  nonce: string;
  scriptUri: string;
  css: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${options.nonce}'; img-src ${options.cspSource} data:;" />
<title>NeuroCode</title>
<style>${options.css}</style>
</head>
<body>
<div id="root"></div>
<script nonce="${options.nonce}" src="${options.scriptUri}"></script>
</body>
</html>`;
}
