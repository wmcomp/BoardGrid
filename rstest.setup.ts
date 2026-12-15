import { afterEach, expect, rs } from '@rstest/core';
import * as jestDomMatchers from '@testing-library/jest-dom/matchers';
import { cleanup } from '@testing-library/react';

// Rstest leaves some Node globals in place. Use the DOM realm for browser APIs.
const dom = window.frames as typeof window;
rs.stubGlobal('AbortController', dom.AbortController);
rs.stubGlobal('localStorage', dom.localStorage);
rs.stubGlobal('FormData', dom.FormData);

expect.extend(jestDomMatchers);
afterEach(cleanup);
