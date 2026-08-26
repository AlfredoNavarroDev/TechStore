// Decodifica el payload de un JWT sin verificar firma — se usa solo sobre tokens que
// ya vienen de nuestro propio backend (HTTPS, servidor a servidor), no de una fuente
// no confiable, así que no hace falta reverificar la firma acá (research.md §2).
export interface DecodedAccessToken {
  sub: string;
  role: string;
  exp: number;
}

export function decodeAccessToken(token: string): DecodedAccessToken {
  const payload = token.split(".")[1];
  const json = Buffer.from(payload, "base64url").toString("utf-8");
  return JSON.parse(json) as DecodedAccessToken;
}
