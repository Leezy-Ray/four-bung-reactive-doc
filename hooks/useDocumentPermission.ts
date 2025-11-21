import { useState, useEffect, useCallback } from 'react';
import type { DocumentPermission } from '@/types/editor';

export function useDocumentPermission(documentId: number | undefined) {
  const [permission, setPermission] = useState<DocumentPermission>(null);

  const fetchDocumentPermission = useCallback(async (id: number) => {
    try {
      const response = await fetch(`/api/documents/${id}/permission`);
      const result = await response.json();
      if (result.success) {
        setPermission(result.data.permission);
      } else {
        setPermission('none');
      }
    } catch (error) {
      console.error('Error fetching document permission:', error);
      setPermission('none');
    }
  }, []);

  useEffect(() => {
    if (documentId) {
      fetchDocumentPermission(documentId);
    } else {
      setPermission(null);
    }
  }, [documentId, fetchDocumentPermission]);

  return permission;
}
