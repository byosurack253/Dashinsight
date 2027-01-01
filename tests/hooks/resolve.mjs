export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@react-native-async-storage/async-storage') {
    return { url: new URL('./fake-async-storage.mjs', import.meta.url).href, shortCircuit: true };
  }
  if (specifier === 'react-native') {
    return { url: new URL('./fake-rn.mjs', import.meta.url).href, shortCircuit: true };
  }
  if (specifier.startsWith('@/')) {
    const mapped = new URL('../../' + specifier.slice(2), import.meta.url);
    return resolveWithExtensions(mapped.href, context, nextResolve);
  }
  if (specifier.startsWith('.') && context.parentURL) {
    const mapped = new URL(specifier, context.parentURL);
    return resolveWithExtensions(mapped.href, context, nextResolve);
  }
  return nextResolve(specifier, context);
}

async function resolveWithExtensions(href, context, nextResolve) {
  const candidates = [href, href + '.ts', href + '.tsx', href + '.mjs', href + '.js'];
  let lastError;
  for (const candidate of candidates) {
    try {
      return await nextResolve(candidate, context);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
