// The app's first import, so that a module that fails to start is reported too.
import { telemetry } from './telemetry';

telemetry.listen();
