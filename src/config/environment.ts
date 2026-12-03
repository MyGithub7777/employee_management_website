import { parseEnvironment } from './parseEnvironment';

export const environment = parseEnvironment({ ...import.meta.env });
