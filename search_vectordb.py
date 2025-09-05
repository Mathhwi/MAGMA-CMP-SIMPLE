#!/usr/bin/env python3
import sys
import json
import chromadb

def search_magma_concepts(query, n_results=5):
    try:
        # 벡터 DB 클라이언트
        client = chromadb.PersistentClient(path="./vectordb")
        collection = client.get_collection("magma-handbook")
        
        # 검색 수행
        results = collection.query(
            query_texts=[query],
            n_results=n_results
        )
        
        if results['documents'] and results['documents'][0]:
            # 유니코드 문제 문자들을 ASCII로 변환
            cleaned_results = []
            for doc in results['documents'][0]:
                # 문제가 되는 유니코드 문자들을 ASCII로 변환
                cleaned_doc = doc.encode('ascii', 'ignore').decode('ascii')
                cleaned_results.append(cleaned_doc)
            
            return {
                "success": True,
                "results": cleaned_results,
                "count": len(cleaned_results)
            }
        else:
            return {
                "success": True,
                "results": [],
                "count": 0
            }
            
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "results": [],
            "count": 0
        }

if __name__ == "__main__":
    # Windows 인코딩 문제 완전 해결
    import os
    os.environ['PYTHONIOENCODING'] = 'utf-8'
    
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "Query parameter required"}, ensure_ascii=True))
        sys.exit(1)
    
    query = sys.argv[1]
    n_results = int(sys.argv[2]) if len(sys.argv) > 2 else 5
    
    try:
        result = search_magma_concepts(query, n_results)
        # 완전히 ASCII 안전한 출력
        print(json.dumps(result, ensure_ascii=True, separators=(',', ':')))
    except Exception as e:
        error_result = {"success": False, "error": str(e), "results": [], "count": 0}
        print(json.dumps(error_result, ensure_ascii=True, separators=(',', ':')))
