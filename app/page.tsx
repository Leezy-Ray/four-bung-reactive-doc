import Link from 'next/link';

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-gray-50">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Next.js Database Demo</h1>
          <p className="text-lg text-gray-600 mb-8">
            This is a demonstration of database integration with Next.js using Drizzle ORM and PostgreSQL.
          </p>
          
          <div className="bg-white rounded-lg shadow-md p-6 space-y-4">
            <h2 className="text-2xl font-semibold text-gray-800">Database Operations</h2>
            
            <div className="space-y-3">
              <Link 
                href="/test"
                className="block w-full text-center py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-md transition duration-150 ease-in-out"
              >
                View Database Test Page
              </Link>
              
              <Link 
                href="/future-metric-names"
                className="block w-full text-center py-3 px-4 bg-green-600 hover:bg-green-700 text-white font-medium rounded-md transition duration-150 ease-in-out"
              >
                View Future Metric Names
              </Link>
              
              <Link 
                href="/future-metric-mapping"
                className="block w-full text-center py-3 px-4 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-md transition duration-150 ease-in-out"
              >
                View Future Metric Mapping
              </Link>
              
              <Link 
                href="/editor"
                className="block w-full text-center py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-md transition duration-150 ease-in-out"
              >
                View Quill Editor
              </Link>
              
              <div className="pt-4 border-t border-gray-200">
                <h3 className="text-lg font-medium text-gray-800 mb-2">API Endpoints</h3>
                <ul className="space-y-2 text-left text-gray-600">
                  <li>
                    <span className="font-mono">GET /api/products?type=futures</span> - Get all futures
                  </li>
                  <li>
                    <span className="font-mono">GET /api/products?type=factors</span> - Get all factors
                  </li>
                  <li>
                    <span className="font-mono">GET /api/factor-values</span> - Get factor values
                  </li>
                </ul>
              </div>
              
              <div className="pt-4 border-t border-gray-200">
                <h3 className="text-lg font-medium text-gray-800 mb-2">Database Scripts</h3>
                <ul className="space-y-2 text-left text-gray-600">
                  <li>
                    <span className="font-mono">npm run db:generate</span> - Generate migrations
                  </li>
                  <li>
                    <span className="font-mono">npm run db:migrate</span> - Run migrations
                  </li>
                  <li>
                    <span className="font-mono">npm run db:seed</span> - Seed database
                  </li>
                  <li>
                    <span className="font-mono">npm run db:test</span> - Test database connection
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
